-- The avatars bucket and its policies on storage.objects.
--
-- The Storage API writes these rows as the caller's role, with the same JWT
-- claims, so inserting into storage.objects directly as `authenticated` tests
-- the same policies a real upload hits.
begin;
\ir ../helpers.psql
select no_plan();

select tests.create_user('alice@test.local', '{"first_name": "Alice"}') as alice \gset
select tests.create_user('bob@test.local', '{"first_name": "Bob"}') as bob \gset

-- Storage blocks deletes from SQL unless this is set; the API sets it too.
select set_config('storage.allow_delete_query', 'true', true);

-- ---------------------------------------------------------------- the bucket
select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'$$,
  $$values (true, 5242880::bigint, '{image/jpeg,image/png,image/webp,image/gif}'::text[])$$,
  'the avatars bucket is public, limited to 5 MB and four image types');

select is(
  (select count(*) from pg_policy
   where polrelid = 'storage.objects'::regclass and polname ilike '%avatar%' and polcmd = 'w'),
  0::bigint, 'there is no update policy: avatar files are never overwritten');

-- ---------------------------------------------------------------- own folder
select tests.authenticate_as(:'alice');
select lives_ok(
  format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    :'alice' || '/one.jpg', :'alice'),
  'a user uploads into their own folder');
select results_eq(
  $$select name from storage.objects where bucket_id = 'avatars'$$,
  array[:'alice' || '/one.jpg'],
  'a user sees only their own avatar files');
select is(
  tests.error_state(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    :'bob' || '/evil.jpg', :'alice')),
  '42501', 'a user cannot upload into another user''s folder');
select is(
  tests.error_state(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    :'alice' || '/nested/deep.jpg', :'alice')),
  '42501', 'a nested folder is refused');
select is(
  tests.error_state(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    'loose.jpg', :'alice')),
  '42501', 'a file outside any folder is refused');
reset role;

-- Bob's file exists, but Alice can neither see nor delete it.
select tests.authenticate_as(:'bob');
select lives_ok(
  format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    :'bob' || '/bob.jpg', :'bob'),
  'bob uploads into his own folder');
reset role;

select tests.authenticate_as(:'alice');
select is(
  tests.rows_changed(format($$delete from storage.objects where bucket_id = 'avatars' and name = %L$$, :'bob' || '/bob.jpg')),
  0::bigint, 'a user cannot delete another user''s file');
select is(
  tests.rows_changed(format($$delete from storage.objects where bucket_id = 'avatars' and name = %L$$, :'alice' || '/one.jpg')),
  1::bigint, 'a user deletes their own file');
reset role;

select is((select count(*) from storage.objects where bucket_id = 'avatars' and name = :'bob' || '/bob.jpg'),
  1::bigint, 'bob''s file is still there');

-- ---------------------------------------------------------------- refusals
select tests.act_as_anon();
select is(
  tests.error_state(format($$insert into storage.objects (bucket_id, name) values ('avatars', %L)$$,
    :'alice' || '/anon.jpg')),
  '42501', 'anon cannot upload');
reset role;

update public.profiles set deleted_at = now() where id = :'bob';
select tests.authenticate_as(:'bob');
select is(
  tests.error_state(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$,
    :'bob' || '/after.jpg', :'bob')),
  '42501', 'a deleted profile cannot upload');
select is_empty($$select 1 from storage.objects where bucket_id = 'avatars'$$,
  'a deleted profile sees no avatar files');
reset role;

select * from finish();
rollback;
