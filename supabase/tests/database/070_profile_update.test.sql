-- update_my_profile and the avatar_path owner check.
begin;
\ir ../helpers.psql
select no_plan();

select tests.create_user('alice@test.local', '{"first_name": "Alice"}') as alice \gset
select tests.create_user('bob@test.local', '{"first_name": "Bob", "phone": "9876543210"}') as bob \gset

-- A valid call, reused below with one argument changed at a time.
create function tests.save_profile(
  p_phone text default '+91 98765 43210',
  p_dob date default '2000-01-15',
  p_first text default 'Alicia',
  p_gender public.gender default 'female',
  p_college uuid default null,
  p_bio text default '  Hello there  '
)
returns void
language sql
as $$
  select public.update_my_profile(p_first, 'Smith', p_college, p_phone, p_gender, p_dob, p_bio);
$$;
grant execute on function tests.save_profile to anon, authenticated;

insert into public.colleges (id, name, status) values
  ('30000000-0000-4000-8000-000000000001', 'Test Verified College', 'verified'),
  ('30000000-0000-4000-8000-000000000002', 'Test Rejected College', 'rejected');

-- ---------------------------------------------------------------- who may call
select ok(not has_function_privilege('anon',
  'public.update_my_profile(text, text, uuid, text, public.gender, date, text)', 'execute'),
  'anon cannot execute update_my_profile');
select ok(has_function_privilege('authenticated',
  'public.update_my_profile(text, text, uuid, text, public.gender, date, text)', 'execute'),
  'authenticated can execute update_my_profile');
select ok(not p.prosecdef, 'update_my_profile runs as the caller (security invoker)')
from pg_proc p where p.oid = 'public.update_my_profile(text, text, uuid, text, public.gender, date, text)'::regprocedure;

-- authenticated role without a user ID (no sub claim).
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role authenticated;
select is(tests.error_code('select tests.save_profile()'), 'NOT_AUTHENTICATED',
  'a call without a signed-in user gives NOT_AUTHENTICATED');
reset role;

-- ---------------------------------------------------------------- the owner saves
select tests.authenticate_as(:'alice');
select lives_ok($$select tests.save_profile(p_college => '30000000-0000-4000-8000-000000000001')$$,
  'the owner saves their profile');
reset role;

select results_eq(
  format($$select first_name, last_name, college_id from public.profiles where id = %L$$, :'alice'),
  $$values ('Alicia'::text, 'Smith'::text, '30000000-0000-4000-8000-000000000001'::uuid)$$,
  'names and college reach profiles');
select results_eq(
  format($$select phone, gender, date_of_birth, bio from public.profile_private where profile_id = %L$$, :'alice'),
  $$values ('+91 98765 43210'::text, 'female'::public.gender, '2000-01-15'::date, 'Hello there'::text)$$,
  'phone, gender, birth date and the trimmed bio reach profile_private');

select tests.authenticate_as(:'alice');
select lives_ok($$select tests.save_profile(p_bio => '   ')$$, 'a blank bio is accepted');
reset role;
select is((select bio from public.profile_private where profile_id = :'alice'), null,
  'a blank bio is stored as null');

-- ---------------------------------------------------------------- refusals
select tests.authenticate_as(:'alice');
select is(tests.error_code($$select tests.save_profile(p_phone => '12345', p_first => 'Changed')$$),
  'VALIDATION', 'a bad phone gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_dob => (current_date - interval '15 years')::date, p_first => 'Changed')$$),
  'VALIDATION', 'someone under 16 gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_phone => '  ')$$),
  'VALIDATION', 'a missing phone gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_gender => null)$$),
  'VALIDATION', 'a missing gender gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_dob => null)$$),
  'VALIDATION', 'a missing birth date gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_first => ' ')$$),
  'VALIDATION', 'an empty first name gives VALIDATION');
select is(tests.error_code($$select tests.save_profile(p_college => '30000000-0000-4000-8000-000000000002')$$),
  'VALIDATION', 'a rejected college gives VALIDATION');
reset role;

select is((select first_name from public.profiles where id = :'alice'), 'Alicia',
  'a refused save changes nothing in profiles (both updates are one transaction)');

-- It touches only the caller's rows, and never role or email.
select is((select first_name from public.profiles where id = :'bob'), 'Bob',
  'another user''s profile is untouched');
select is((select phone from public.profile_private where profile_id = :'bob'), '9876543210',
  'another user''s private profile is untouched');
select is((select role::text from public.profiles where id = :'alice'), 'student',
  'the role is unchanged');
select is((select email::text from public.profile_private where profile_id = :'alice'), 'alice@test.local',
  'the email is unchanged');

-- A deleted profile cannot be saved.
update public.profiles set deleted_at = now() where id = :'bob';
select tests.authenticate_as(:'bob');
select is(tests.error_code('select tests.save_profile()'), 'NOT_ALLOWED',
  'a deleted profile gives NOT_ALLOWED');
reset role;

-- ---------------------------------------------------------------- avatar_path
select tests.authenticate_as(:'alice');
select is(
  tests.rows_changed(format($$update public.profiles set avatar_path = %L where id = %L$$,
    :'alice' || '/3f1c2b7e-photo.jpg', :'alice')),
  1::bigint, 'an avatar in your own folder is accepted');
select is(
  tests.error_state(format($$update public.profiles set avatar_path = %L where id = %L$$,
    :'bob' || '/photo.jpg', :'alice')),
  '23514', 'an avatar in another user''s folder is refused');
select is(
  tests.error_state(format($$update public.profiles set avatar_path = %L where id = %L$$,
    :'alice' || '/..', :'alice')),
  '23514', 'a .. path is refused');
select is(
  tests.error_state(format($$update public.profiles set avatar_path = %L where id = %L$$,
    :'alice' || '/../' || :'bob' || '/photo.jpg', :'alice')),
  '23514', 'a path that climbs out of the folder is refused');
select is(
  tests.error_state(format($$update public.profiles set avatar_path = %L where id = %L$$,
    'photo.jpg', :'alice')),
  '23514', 'a path without the owner folder is refused');
select is(
  tests.rows_changed(format($$update public.profiles set avatar_path = null where id = %L$$, :'alice')),
  1::bigint, 'removing the avatar is accepted');
reset role;

select * from finish();
rollback;
