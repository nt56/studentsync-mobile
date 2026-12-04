-- =============================================================================
-- Phase 1, plan 02: profile edits and avatars
--
--   1. avatar_path may only point into the owner's own folder.
--   2. update_my_profile(): one call saves profiles + profile_private together.
--   3. The `avatars` Storage bucket and its policies.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. avatar_path belongs to its owner
-- -----------------------------------------------------------------------------
-- Files live at avatars/<user id>/<file name>. Without this check a user could
-- point their profile at someone else's photo. The file name may not start
-- with a dot, which also rules out `..`, and it may not contain a slash.
alter table public.profiles
  add constraint profiles_avatar_path_owner check (
    avatar_path is null
    or avatar_path ~ ('^' || id::text || '/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$')
  );


-- -----------------------------------------------------------------------------
-- 2. update_my_profile
-- -----------------------------------------------------------------------------
-- Called over the Data API as an RPC: supabase.rpc('update_my_profile', {...}).
--
-- SECURITY INVOKER (the default, written out to be explicit): the function runs
-- as the caller, so the column grants, the RLS policies and the validation
-- triggers from the foundation migration all still apply. It needs no extra
-- rights, so it gets none. Its only job is to make the two updates one
-- transaction: if the second one fails, the first is rolled back.
--
-- A save always leaves a complete profile (gender, date of birth and phone
-- set), so the app's complete-profile screen and this function agree.
create function public.update_my_profile(
  p_first_name text,
  p_last_name text,
  p_college_id uuid,
  p_phone text,
  p_gender public.gender,
  p_date_of_birth date,
  p_bio text
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows integer;
begin
  if v_uid is null then
    perform private.raise_error('NOT_AUTHENTICATED', 'Sign in to continue.', 401);
  end if;

  if nullif(btrim(p_phone), '') is null then
    perform private.raise_error('VALIDATION', 'Enter your phone number.', 400);
  end if;
  if p_gender is null then
    perform private.raise_error('VALIDATION', 'Choose a gender.', 400);
  end if;
  if p_date_of_birth is null then
    perform private.raise_error('VALIDATION', 'Enter your date of birth.', 400);
  end if;

  -- Names are trimmed and checked by the profiles_validate trigger.
  update public.profiles
  set first_name = coalesce(p_first_name, ''),
      last_name = coalesce(p_last_name, ''),
      college_id = p_college_id
  where id = v_uid;
  get diagnostics v_rows = row_count;
  -- RLS hides a deleted profile, so the update finds nothing.
  if v_rows = 0 then
    perform private.raise_error('NOT_ALLOWED', 'This account can no longer be changed.', 403);
  end if;

  -- Phone, age and bio are checked by the profile_private_validate trigger.
  update public.profile_private
  set phone = btrim(p_phone),
      gender = p_gender,
      date_of_birth = p_date_of_birth,
      bio = nullif(btrim(p_bio), '')
  where profile_id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    perform private.raise_error('NOT_ALLOWED', 'This account can no longer be changed.', 403);
  end if;
end;
$$;

comment on function public.update_my_profile(text, text, uuid, text, public.gender, date, text) is
  'Saves the caller''s names, college, phone, gender, date of birth and bio in one transaction.';

revoke execute on function public.update_my_profile(text, text, uuid, text, public.gender, date, text)
  from public, anon;
grant execute on function public.update_my_profile(text, text, uuid, text, public.gender, date, text)
  to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 3. Avatars bucket
-- -----------------------------------------------------------------------------
-- A public bucket serves every file by URL without any read policy, which is
-- what a profile photo needs. Writes still go through the policies below.
-- The app uploads 512x512 JPEGs; the limit and types are the backstop.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, '{image/jpeg,image/png,image/webp,image/gif}')
on conflict (id) do nothing;

-- Storage objects are rows in storage.objects, protected by RLS like any table.
-- storage.foldername('<uid>/<file>.jpg') is '{<uid>}', so the checks below allow
-- exactly one folder level, named after the caller.
--
-- There is no UPDATE policy: every upload gets a new random name, so files are
-- never overwritten and no app ever shows a stale cached photo.
create policy "Users upload avatars to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 1
    and (select private.is_active_user())
  );

-- Public URLs need no SELECT policy. This one is for listing and deleting
-- your own files: Storage reads the row before it deletes it.
create policy "Users see their own avatar files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_active_user())
  );

create policy "Users delete their own avatar files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_active_user())
  );
