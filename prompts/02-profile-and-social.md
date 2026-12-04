# 02: Profile, avatar, Google and GitHub (Phase 1, part 2 of 2)

Status: **built, pending sign-off** (approved and built December 4, 2026). Unchecked items below were not verified. Builds on [01-auth-and-shell](01-auth-and-shell.md).

## Goal

A signed-in user can:

- edit their profile;
- set or remove a profile photo;
- if they signed in with Google or GitHub, finish their profile before entering the app.

Google sign-in is native; GitHub uses the in-app browser. Phase 1 is done when every sign-in method works on Android and each role lands correctly.

## Decisions

Answered on December 4, 2026 (see plan 01): GitHub stays; Google uses the free `@react-native-google-signin/google-signin` with the nonce check off.

Defaults I picked (say if you want any changed):

- **Profile saves go through one SQL function**, `update_my_profile`. A save touches `profiles` and `profile_private`. The rules say a write to more than one row is a function in one transaction, so the save can never be half done.
  - It is `security invoker`: it runs as the caller, so the existing grants, RLS and validation triggers still apply.
- **A complete profile has a gender, a date of birth and a phone**, the fields sign-up requires. Until then the app shows only `complete-profile`, with a sign-out link. That screen is the only place the 16+ age rule can be applied to OAuth accounts. It applies to every role.
  - Seed accounts get these fields, so they are not blocked.
- **The form keeps the web's rules:** names 2 to 50, phone 10 to 15 digits, age 16+, bio up to 500. College stays optional. Email and role are read-only.
- **Avatars:**
  - Picked from the library, square crop, resized on the phone to 512 × 512 JPEG at 0.8 quality.
  - Uploaded to `avatars/<user id>/<random uuid>.jpg`.
  - Then `avatar_path` is saved, and the old file is deleted (best effort).
  - A new name each time means no overwrite, so the policies need no `update` and caches never show a stale photo.
  - Deleting the old file moves to an outbox job in Phase 4, as SYSTEM_DESIGN says.
- **"Remove photo" is added.** The web had no way to remove a photo.
- **`avatar_path` must start with the owner's ID** (a check constraint), so a user can't point their profile at someone else's file.
- **GitHub is tested on staging, not locally.**
  - A GitHub OAuth app allows one callback URL, and the phone cannot reach `127.0.0.1` on your computer.
  - Google needs no callback, so it works against both.
- **Account linking:** Supabase links Google or GitHub to an existing account with the same *verified* email. This difference from the web is already recorded in SYSTEM_DESIGN.
  - A GitHub account whose email isn't verified gets a separate account. The app doesn't try to merge them.
- **`studentsync://auth/callback` gets a route** that shows a spinner. That way the deep link never lands on "not found" while the browser hands back.

## What you will learn

- **RPC:** a Postgres function called with `supabase.rpc('update_my_profile', …)`. Grants control who may execute it.
- **`security invoker` vs `definer`:**
  - This function doesn't need extra rights, so it runs as the caller and RLS still applies.
  - Definer is only for functions that must bypass RLS on purpose.
- **Storage policies:** Storage objects are rows in `storage.objects`, protected by RLS like any table. `storage.foldername(name)[1] = auth.uid()::text` limits a user to their own folder.
  - A **public** bucket serves files by URL without any read policy.
  - Writes still need policies.
- **OAuth with PKCE:**
  1. The app creates a secret verifier and sends only its hash to Supabase.
  2. GitHub sends back a one-time `code`.
  3. Only the phone that holds the verifier can trade it for a session.
  4. Anyone who intercepts the deep link gets nothing useful.
- **ID token sign-in:** Google signs a token on the phone, and `signInWithIdToken` asks Supabase to check that signature against your client IDs.
  - The **nonce** would bind the token to one sign-in attempt.
  - The free library can't send one, so a stolen token could be replayed until it expires (about 1 hour). That is the trade-off accepted for now.

## Backend

### Migration `profile_and_avatars` (`npx supabase migration new profile_and_avatars`)

1. **`profiles_avatar_path_owner` check:** `avatar_path is null or avatar_path ~ ('^' || id::text || '/[A-Za-z0-9._-]{1,100}$')`.
2. **`public.update_my_profile(p_first_name text, p_last_name text, p_college_id uuid, p_phone text, p_gender gender, p_date_of_birth date, p_bio text) returns void`:**
   - `security invoker`, `set search_path = ''`, `volatile`.
   - Raises `NOT_AUTHENTICATED` (401) without `auth.uid()`.
   - Updates the caller's `profiles` row (names, college) and `profile_private` row (phone, gender, date of birth, bio) in one transaction.
   - Empty strings become `null` for the optional fields.
   - If either update changes 0 rows (deleted profile), it raises `NOT_ALLOWED` (403).
   - `revoke execute … from public, anon`; `grant execute … to authenticated`.
3. **Bucket `avatars`:** `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', true, 5242880, '{image/jpeg,image/png,image/webp,image/gif}') on conflict (id) do nothing`.
4. **Policies on `storage.objects`**, all `to authenticated`, with bucket `avatars`, the folder equal to `(select auth.uid())::text` and `(select private.is_active_user())`:
   - `insert`: `with check`.
   - `select`: needed to list and delete your own files.
   - `delete`.
   - There is no `update` policy, because files are never overwritten.

Before writing it, check the current Storage docs and `\d storage.objects` on the local stack for the column names and for whether policies on `storage.objects` need anything new.

### Seed

`seed.sql` and `scripts/seed-staging.mjs` give the three seed accounts a phone, a gender and a date of birth. The staging script updates accounts that already exist.

### Config (`supabase/config.jsonc`)

- **`auth.external.google`:**
  - `enabled: true`.
  - `client_id: "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"`, the web client ID first, then the Android ID, comma-separated.
  - `secret: "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"`.
  - `skip_nonce_check: true`.
- **`auth.external.github`:**
  - `enabled: true`, with `env()` client ID and secret.
  - Locally it is set up but untested.
- **`supabase/.env`** (gitignored) holds those values locally. If it's missing, the stack still starts with the providers off.

### Tests (`supabase/tests/database/070_profile_update.test.sql`, `080_avatars.test.sql`)

- **`update_my_profile`:**
  - The owner updates both tables.
  - `anon` cannot execute it.
  - An unauthenticated call gives `NOT_AUTHENTICATED`.
  - A deleted profile gives `NOT_ALLOWED`.
  - A bad phone or an age under 16 gives `VALIDATION`, and nothing in either table changes.
  - It cannot change `role`, the email or another user's rows.
- **`avatar_path`:** your own folder is accepted; another user's folder or a path with `..` is refused.
- **Storage:**
  - The bucket exists with the 5 MB limit and the four types.
  - A user can insert, see and delete in their own folder, but not in another user's.
  - `anon` cannot insert.
  - A deleted profile cannot insert.
- **Schema hygiene** (existing test): still passes with the new function.

## App

### Packages (`npx expo install`)

These are already listed in TECH_STACK.md:

- `@react-native-google-signin/google-signin`, with its config plugin. Add `iosUrlScheme` only when iOS is set up.
- `expo-image-manipulator`.

`expo-image-picker`, `expo-web-browser` and `expo-crypto` are already installed.

### Endpoints and helpers

- **`profile-api.ts`:**
  - `updateProfile` calls the RPC and invalidates `Me`.
  - `setAvatar(file)`: upload, update `avatar_path`, delete the old file.
  - `removeAvatar`.
- **`src/lib/avatar.ts`:**
  - `prepareAvatar(uri)`: manipulate, resize and save as JPEG.
  - `avatarUrl(path)`: `getPublicUrl`.
  - Upload bytes come from `fetch(uri).arrayBuffer()`.
- **`auth-api.ts`:**
  - `signInWithGoogle`: `GoogleSignin.signIn()`, then `signInWithIdToken({ provider: 'google', token })`.
  - `signInWithGitHub`: `signInWithOAuth({ provider: 'github', options: { redirectTo: 'studentsync://auth/callback', skipBrowserRedirect: true } })`, then `WebBrowser.openAuthSessionAsync`, then `exchangeCodeForSession(code)`.
  - A cancelled browser or picker returns quietly, with no error message.
  - `signOut` also calls `GoogleSignin.signOut()`, so the next Google sign-in can pick another account.
- **`src/lib/profile.ts`:** `isProfileComplete(me)` and the form defaults. Tested in Jest.
- **`validators.ts`:** `profileSchema`, shared by the edit and complete-profile screens.

### Screens

| Route | Content |
| --- | --- |
| `complete-profile` | "Finish your profile": names (prefilled), gender, date of birth, phone, optional college. Save, then the role's tabs. "Sign out" link. |
| `settings/profile` | Avatar picker, then the same fields plus bio, email shown read-only. Save and Discard. |
| `auth/callback` | Spinner only |
| `(auth)/sign-in`, `sign-up`, `(public)/welcome` | "Continue with Google" and "Continue with GitHub" buttons |
| Profile summary (plan 01) | Avatar image, plus an "Edit profile" row |

- **`src/components/profile/avatar-picker.tsx`** (rewritten):
  - Asks for photo permission, then shows the picked image at once.
  - Shows a spinner on the badge while uploading.
  - On failure it goes back to the old photo with the reason.
  - The menu has "Choose photo" and "Remove photo".
- **Guard:** signed in with an incomplete profile, only `complete-profile` is reachable.
- **States:**
  - Loading uses `Spinner`; a failed load uses `ErrorState` with retry.
  - Saving disables the form.
  - `VALIDATION` errors show under their fields where possible.
  - Offline gives "No internet connection".

### Environment and config

- `.env`: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (required for the Google button; without it the button is hidden).
- `app.json`: the Google sign-in plugin.

## Files

**New:**

- `supabase/migrations/<timestamp>_profile_and_avatars.sql`
- Tests `070`, `080`
- `src/lib/avatar.ts`, `src/lib/profile.ts`
- Routes `complete-profile.tsx`, `settings/profile.tsx`, `auth/callback.tsx`
- `src/components/auth/social-buttons.tsx`
- `__tests__/profile.test.ts`

**Changed:**

- `supabase/config.jsonc`, `seed.sql`
- `scripts/seed-staging.mjs`
- `src/types/database.ts` (regenerated)
- `profile-api.ts`, `auth-api.ts`, `validators.ts`
- `avatar-picker.tsx`, `profile-summary.tsx`
- Auth screens, root layout guards
- `app.json`, `package.json`
- `docs/DATABASE.md` (function, bucket, constraint), `docs/OPERATIONS.md` (Google and GitHub setup), `docs/ROADMAP.md`, `AGENTS.md`

## Progress

- [x] Plan approved; plan 01 reviewed (fixes listed in Handoff)
- [x] Migration written; `db reset` clean; tests `070`, `080` pass; `db lint` and advisors clean
- [x] Seed updated (local and staging script); types regenerated
- [x] `update_my_profile` endpoint; edit and complete-profile screens; guard
- [x] Avatar prepare, upload, remove; picker rewritten (Storage API checked by `auth:smoke`; not run on the device)
- [ ] Google sign-in (local and staging): code written; needs Google Cloud client IDs
- [ ] GitHub sign-in (staging): code written; needs the GitHub OAuth app
- [x] Dev client rebuilt and installed on the emulator
- [ ] Android run of every flow, light and dark (only the edit screen was seen, in dark theme)
- [ ] Staging deploy green (push the branch); docs, ROADMAP and AGENTS updated (done); Result written after sign-off

## Handoff

**Done and checked:** migration `profile_and_avatars` (owner check on `avatar_path`, `update_my_profile`, public `avatars` bucket with insert/select/delete policies), 119 pgTAP tests, 116 Jest tests, `auth:smoke` 30 checks (now also RPC and Storage over HTTP), `db:lint` + advisors, `doctor`, `export:native`. App: shared profile form, `complete-profile`, `settings/profile`, `auth/callback`, avatar picker, social buttons on welcome, sign-in and sign-up step 1, "Edit profile" and avatar on the profile tab. On the emulator the edit screen loaded the seeded student in dark theme; the run stopped there because someone else was typing on the emulator.

**Plan 01 review fixes made here** (an independent review of commit 90a57ec, then checked):
- Supabase skips "require current password" for sessions from a typed code (every sign-up): proved by `auth:smoke`. `changePassword` now checks the current password with a throwaway memory-only client first. The real error code is `current_password_invalid` (it showed "Something went wrong").
- A failed background refetch (offline, app refocused) sent a signed-in user to `account-problem`; a cached profile now wins.
- While the profile loads after sign-in every guard was false ("not found"); the gate now keeps the last screens (`src/hooks/use-gate.ts`).
- Reset by code: a failed password step spent the code. The recovery session is kept for a retry (same email only) and ended when the screen is left.
- "Other devices were signed out" was claimed even when that call failed.
- Sign-out could leave the session on disk if supabase-js failed to remove it; it is now wiped directly.
- `queryFn`s that throw now become `AppError` (`attempt`), not raw messages.
- College picker showed "No colleges found" on errors; secure-kv could loop forever on a broken file and failed forever if the Keystore threw; welcome now shows the "account no longer available" notice; account-problem shows progress and a server-vs-offline message; `verify` without an email redirects; app phone rule now equals the database's (`98765.43210` was accepted then dropped); Sentry scrubs URL-encoded emails and drops `extra`.

**Decisions and why:**
- `update_my_profile` also requires phone, gender and date of birth, so any save leaves a complete profile (the plan only made them required in the form).
- The Google sign-in config plugin is NOT in `app.json`: without Firebase it only adds an iOS URL scheme and throws without `iosUrlScheme`. Android autolinks the module. Add it with iOS.
- `avatar_path` regex disallows a leading dot (the plan's regex accepted `<id>/..`) and nested folders; the upload policy also requires exactly one folder.
- VALIDATION errors show the server's message as a form error (it is written for people in SQL); per-field mapping from the server was not added because the form checks the same rules first.
- Without `supabase/.env` the providers report enabled but fail; the Google button is hidden without `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- Google/GitHub-only accounts don't see "Change password" (`Me.hasPassword` from `app_metadata.providers`).
- `scripts/seed-staging.mjs` now overwrites phone, gender and date of birth of the three demo accounts on every run.

**Next step:** run Verification 2–6 on the emulator (Metro: `npm run start:dev-client`, then `adb reverse tcp:54321 tcp:54321` and `tcp:8081`), do "You need to" 1–5 for Google and GitHub, push the branch for the staging deploy, then write `## Result` and mark both plans done.

## Verification

1. `npm run validate`, `npm run db:test` and `npm run db:lint` pass. `npm run doctor` and `npm run export:native` pass. Regenerated types show no diff.
2. **Android, local stack:**
   1. Edit every profile field and save.
   2. Invalid phone or age: the field error shows and nothing is saved.
   3. Set a photo, replace it (the old file is gone from Studio's Storage view), then remove it.
   4. Sign out, sign in as another account: no photo or field from the first account shows.
3. **Google (local and staging):**
   1. A new Google account lands on `complete-profile`, can't skip it, and then lands on student tabs.
   2. A Google account whose email matches an existing email account signs into that account.
4. **GitHub (staging):**
   1. Sign-in opens the browser and returns to the app signed in.
   2. Cancelling returns quietly.
5. **Each role:** student, organizer and admin land on their own tabs. Sign-out and then sign-in as another role shows nothing from the first (RTK cache, slices, avatar).
6. Light and dark themes, the Android keyboard on both forms, airplane mode on save ("No internet connection").

## You need to

1. **Google Cloud:**
   1. Create an OAuth consent screen.
   2. Create a **Web** client ID (its ID and secret go into Supabase).
   3. Create an **Android** client ID with package `com.studentsync.mobile` and the SHA-1 of your debug keystore. I'll give you the command.
   4. Add both IDs to `supabase/.env` and the staging dashboard (web ID first), with "Skip nonce check" on.
2. **GitHub:** create an OAuth app with callback `https://<staging ref>.supabase.co/auth/v1/callback`. Put its ID and secret in the staging dashboard's GitHub provider.
3. **Staging dashboard:** add `studentsync://auth/callback` to the redirect URLs, if it isn't there yet.
4. Put `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in `.env`, then **rebuild the dev client** (`npm run android`).
5. To test GitHub and Google on staging, point `.env` at staging, then back to local afterwards.
6. After merging, run `npm run db:seed:staging` again so the staging seed accounts get their new fields.
