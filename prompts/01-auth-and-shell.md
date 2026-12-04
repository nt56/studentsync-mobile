# 01: Email auth and app shell (Phase 1, part 1 of 2)

Status: **built, pending sign-off** (approved and built December 4, 2026). Unchecked items below were not verified. Reviewed during plan 02; the bugs found are fixed there (see its Handoff).

Part 2 is [02-profile-and-social](02-profile-and-social.md): profile edit, avatar, complete-profile, Google and GitHub. Build this plan first.

## Goal

The app talks only to its own Supabase backend. A person can:

- open the app signed out and see the welcome screen;
- sign up with email, confirm with a 6-digit code and sign in;
- reset a forgotten password with a code, and change their password;
- sign out.

After sign-in, each role lands on its own tab bar. Screens from later phases show a "coming in Phase N" placeholder. The old web-backend client (axios, cookie session, Socket.IO) and every screen built on it are deleted.

## Decisions

Asked and answered on December 4, 2026:

| Question | Answer |
| --- | --- |
| Where guests land | Welcome screen, with "Browse events", "Sign in" and "Create account" |
| GitHub sign-in | Kept (built in plan 02) |
| Google library | Free `@react-native-google-signin/google-signin` with Supabase's nonce check off for Google (plan 02) |
| Old web-backend code | Deleted. Tabs show placeholders; reusable UI stays; git history keeps the rest |

Defaults I picked (say if you want any changed):

- **Session storage is our own small adapter** over a SQLCipher database (`auth.db`). The key is 32 random bytes in `expo-secure-store`. Supabase's quickstart uses `expo-sqlite/localStorage`, but that has no documented encryption option. On open, the adapter checks `PRAGMA cipher_version` and refuses to run unencrypted.
- **PKCE flow** (`flowType: 'pkce'`) on the client, which GitHub needs in plan 02. Typed codes (sign-up, reset) don't depend on it.
- **Sign-out is `scope: 'local'`.** It ends this phone's session only, like the web. It still works offline: the local session is cleared first.
- **Changing the password signs out your other devices** (`signOut({ scope: 'others' })`). The web didn't do this, but it is the safer default. A reset by code does the same.
- **Change password needs the current password.** Supabase's `require_current_password` setting is on, and the app sends `current_password`. Reauthentication by email nonce (`secure_password_change`) stays off.
- **Password rules match the web:** at least 8 characters, with upper case, lower case and a digit (`password_requirements: lower_upper_letters_digits`). The app checks first and the server enforces.
- **Codes:** 6 digits, valid 1 hour (the web said 1 hour too). Resend is allowed once every 60 s, and the screen shows a countdown.
- **Sign-up keeps the web's fields:** names, gender, date of birth, phone, optional college, password. These are sent as sign-up metadata, which the Phase 0 trigger already reads. Pending and verified colleges both show in the picker, as on the web.
- **Unknown or unconfirmed email:**
  - Sign-up with an existing email: Supabase doesn't say whether the account exists. The app goes to the code screen either way, so it never reveals which emails have accounts.
  - Sign-in with an unconfirmed email (`email_not_confirmed`): the app sends a new code and opens the code screen.
- **A deleted profile or a failed profile load blocks entry:**
  - Deleted: after sign-in the profile read returns nothing. The app signs out and says "This account is no longer available."
  - Network or server error: the app shows "Couldn't load your account" with Retry and Sign out.
  - Offline launch with a cached profile arrives in Phase 5.
- **Hosted auth settings are a dashboard checklist** for staging, in `docs/OPERATIONS.md`. Local settings live in `config.jsonc`. `supabase config push` would need an access token and pushes everything at once; it can replace the checklist later.
- **Email in development:** local email goes to Mailpit (`http://127.0.0.1:54324`), so Brevo is only needed for staging.
- **Kept packages:** `@react-native-async-storage/async-storage` stays for the theme choice only (not sensitive). `expo-calendar` and `expo-notifications` stay because Phases 3 and 4 use them.
- **Removed packages:** `axios`, `socket.io-client`, `redux-persist`, and `expo-glass-effect` and `expo-symbols` (neither is imported).

## What you will learn

- **How Supabase Auth issues tokens:**
  - It returns a short-lived **access token** (a JWT, 1 hour) and a **refresh token**.
  - Every API call carries the JWT. Postgres reads `auth.uid()` from it, which is how RLS knows who you are.
  - supabase-js refreshes the access token before it expires. That is why the session must be stored safely.
- **Refresh token rotation:** each refresh returns a new refresh token and retires the old one. A stolen, already-used refresh token is rejected (`refresh_token_already_used`).
- **Why the session is encrypted:** whoever holds the refresh token is you until you sign out.
  - **SQLCipher** encrypts the whole database file.
  - The key lives in the Android Keystore or the iOS Keychain through `expo-secure-store`.
  - `PRAGMA cipher_version` proves the encryption is real. Without it, `PRAGMA key` silently does nothing.
- **Email OTP:** the confirmation and recovery email templates show `{{ .Token }}` (the code) instead of a link. `verifyOtp` with `type: 'email'` or `'recovery'` trades the code for a session.
- **Account enumeration:** sign-up and reset requests never say whether an email has an account, so nobody can probe for users.
- **Auth error codes:** the app decides on `error.code` (`invalid_credentials`, `weak_password`, `over_email_send_rate_limit`…), never on the message text. Database errors use the stable code in `hint`, as in Phase 0.
- **Routing guards:** `Stack.Protected` hides whole route groups based on auth state, so a signed-out user cannot even open an app screen by deep link.

## Backend

No migration in this plan. Only auth configuration and email templates change.

### `supabase/config.jsonc` (local)

| Key | Value |
| --- | --- |
| `auth.minimum_password_length` | `8` |
| `auth.password_requirements` | `"lower_upper_letters_digits"` |
| `auth.additional_redirect_urls` | keep `studentsync://auth/callback` |
| `auth.email.enable_confirmations` | `true` (already) |
| `auth.email.otp_length` / `otp_expiry` | `6` / `3600` |
| `auth.email.max_frequency` | `"60s"` |
| `auth.email.require_current_password` | `true` |
| `auth.email.secure_password_change` | `false` |
| `auth.rate_limit.email_sent` | `30` (the default 2 an hour blocks local testing; Brevo's custom SMTP starts at 30) |
| `auth.email.template.confirmation` | subject "Your StudentSync code", `content_path` `./supabase/templates/confirmation.html` |
| `auth.email.template.recovery` | subject "Reset your StudentSync password", `content_path` `./supabase/templates/recovery.html` |

Check each key against `config.jsonc`'s own template comments and `npx supabase --help` before editing. Restart the stack (`db:stop`, `db:start`) to apply them.

### Email templates (`supabase/templates/`)

These are plain, inline-styled HTML using the web's copy, adapted to codes:

- **`confirmation.html`:** "Welcome to StudentSync! Enter this code in the app to confirm your email: **{{ .Token }}**. It expires in 1 hour. If you didn't create a StudentSync account, you can ignore this email."
- **`recovery.html`:** "We received a request to reset your StudentSync password. Enter this code in the app: **{{ .Token }}**. It expires in 1 hour. If you didn't ask for this, your password won't change."

Neither template contains a link. The same files are pasted into the staging dashboard.

### Auth smoke script (`scripts/auth-smoke.mjs`, local only)

This automates the auth checks against the local stack. It refuses any URL that isn't `127.0.0.1` or `localhost`.

1. Sign up a random `@studentsync.test` address with metadata.
2. Read the code from Mailpit's API and `verifyOtp` it.
3. Sign in, read your own profile, and check that the metadata reached `profile_private`.
4. Check the refusals: a weak password gives `weak_password`; a wrong password gives `invalid_credentials`; signing in before confirming gives `email_not_confirmed`.
5. Run a password reset by code, then `updateUser` with the wrong `current_password` (refused) and the right one (accepted).
6. Delete the test user through the Admin API, using the local secret key from `npx supabase status`.

npm script: `auth:smoke`.

## App

### Session and client

- **`src/lib/secure-kv.ts`:** a storage adapter for supabase-js (`getItem`, `setItem`, `removeItem`).
  - It opens `auth.db` once, runs `PRAGMA key` with the key from SecureStore (creating it with `expo-crypto` on first launch), then checks `PRAGMA cipher_version`.
  - It holds one table: `kv(key text primary key, value text not null)`.
  - If the key is missing but the database exists (for example after a backup restore to another phone), it deletes the database and starts signed out.
- **`src/lib/supabase.ts`:** uses `storage: secureKv`, `flowType: 'pkce'`, `autoRefreshToken`, `persistSession` and `detectSessionInUrl: false`. Keep the AppState start and stop of auto-refresh.
- **One-time migration from AsyncStorage:** the old client may have left a Supabase session in AsyncStorage (`sb-*-auth-token`). On first launch it is deleted, not copied. Users sign in again once.
- **`app.json`:** the `expo-sqlite` plugin with `{ "useSQLCipher": true }`.

### Data layer

- **`src/lib/errors.ts`:** `toAppError(err): AppError` returns `{ code, message, fieldErrors, retryable }`.
  - Auth errors map by `error.code`.
  - PostgREST errors map by `hint`, falling back to SQLSTATE.
  - Network failures become `NETWORK` (retryable).
  - Anything else becomes `UNKNOWN`.
  - Messages are written for people, such as "That email or password is wrong."
- **`src/store/api/base-api.ts`:** `createApi` with `fakeBaseQuery<AppError>()`. Every endpoint uses `queryFn` that calls supabase-js and wraps errors with `toApiResult`. Tags: `Me` and `College` for now.
- **`src/store/api/auth-api.ts`** (rewritten), mutations:
  - `signIn`, `signUp`, `verifySignUp`, `resendSignUpCode`
  - `requestPasswordReset`, `resetPassword` (verify the code, set the password, sign out other devices)
  - `changePassword` (with `current_password`, then sign out other devices)
  - `signOut`
- **`src/store/api/profile-api.ts`:** `getMe` reads `profiles` with `role`, `first_name`, `last_name`, `avatar_path`, `deleted_at` and the college `id` and `name`. It also reads `profile_private` and the user's email. Columns are always named; there is no `select *`.
- **`src/store/api/college-api.ts`:** `searchColleges({ search, cursor })` selects `id, name, location` where `status <> 'rejected'`, using `ilike`, ordered by name, 20 to a page.
- **`src/store/slices/auth-slice.ts`:** `status` is `loading`, `signedOut` or `signedIn`. It also holds `userId` and `recovering`.
  - `recovering` holds the router on the reset screen while a recovery session exists but the new password isn't set yet.
- **`src/hooks/use-auth.ts`:** one `onAuthStateChange` listener in the root layout feeds the slice.
  - `useSignOut()` clears the session, resets the RTK Query cache (`resetApiState`) and all slices, and calls `Sentry.setUser(null)`.
- **`src/lib/validators.ts`:** keep the sign-up, sign-in and password schemas, adjusted to the new field names. Add `codeSchema` (6 digits), `resetPasswordSchema` (code, new password, confirm), and the gender value `prefer_not_to_say` (database spelling).

### Crash reporting

- **`@sentry/react-native`**, installed with `npx expo install`:
  - Config plugin in `app.json`.
  - `getSentryExpoConfig` in `metro.config.js`.
  - `Sentry.wrap` on the root layout.
- **`src/lib/sentry.ts`:**
  - `init` only when `EXPO_PUBLIC_SENTRY_DSN` is set, with `sendDefaultPii: false`.
  - `beforeSend` and `beforeBreadcrumb` drop emails, `Authorization` headers, request bodies, URLs with `token` or `code` parameters, and console breadcrumbs.
  - `setUser` sends the user ID only.
- **Source map upload:** off locally. EAS builds upload when the `SENTRY_AUTH_TOKEN` secret is set (documented, not required now).

### Routes and screens

```text
src/app/
  _layout.tsx                 providers, Sentry, auth listener, guards
  (public)/_layout.tsx
  (public)/welcome.tsx        logo, one line, Browse events · Sign in · Create account
  (public)/browse.tsx         placeholder: "Events arrive in Phase 2"
  (auth)/_layout.tsx
  (auth)/sign-in.tsx
  (auth)/sign-up.tsx          the existing 3-step form, kept
  (auth)/verify.tsx           6-digit code, resend with 60 s countdown
  (auth)/forgot-password.tsx  email → "If an account exists, we sent a code"
  (auth)/reset-password.tsx   code + new password + confirm
  account-problem.tsx         deleted account / couldn't load: Retry, Sign out
  (student)/_layout.tsx       Home · Events · My events · Alerts · Profile
  (student)/home.tsx, events.tsx, my-events.tsx, alerts.tsx   placeholders
  (student)/profile.tsx
  organize/(tabs)/_layout.tsx Dashboard · My events · Browse · Alerts · Profile
  organize/(tabs)/dashboard.tsx, events.tsx, browse.tsx, alerts.tsx   placeholders
  organize/(tabs)/profile.tsx
  admin/(tabs)/_layout.tsx    Dashboard · Moderation · Manage · Alerts · Profile
  admin/(tabs)/dashboard.tsx, moderation.tsx, manage.tsx, alerts.tsx   placeholders
  admin/(tabs)/profile.tsx
  settings/password.tsx       change password
  +not-found.tsx
```

- **Guards in the root layout**, using `Stack.Protected`, in this order:
  1. Status `loading`: keep the splash screen.
  2. `signedOut`, or `recovering`: `(public)` and `(auth)`.
  3. `signedIn` with the profile loading: the splash screen stays (with a timeout that leads to `account-problem`).
  4. Profile error or deleted: `account-problem`.
  5. Role `student`, `organizer` or `admin`: that tab group plus `settings/*`.
- **Profile tab:** one shared component, `src/components/profile/profile-summary.tsx`, used by all three `profile.tsx` routes.
  - It shows the avatar (initials until plan 02), the name, the email, a role badge ("Campus Student", "Event Organizer", "Administrator", as on the web), theme, change password, and sign out with a confirmation.
  - "Edit profile" appears in plan 02.
- **`src/components/ui/coming-soon.tsx`:** icon, title, "Arrives in Phase N", one line on what it will do. Used by every placeholder.
- **Reused:** `AnimatedTabBar` for the three tab bars, plus the existing `Button`, `FormField`, `Input`, `Select`, `DateField`, `states.tsx` and theme.
- **Every auth screen:**
  - `KeyboardAvoidingView` that works on Android.
  - A button that disables while busy.
  - A form-level error from `AppError`, field errors under their fields.
  - An offline failure says "No internet connection" and can be retried.
- **Errors shown on sign-in:**
  - `invalid_credentials`: "That email or password is wrong."
  - `email_not_confirmed`: the app sends a new code and opens `verify`.
  - Rate limits: "Too many attempts. Try again in a few minutes."

### Deleted

**Screens and routes:**

- `src/app/(tabs)/`
- `events/`
- `tickets/`
- `bookmarks.tsx`
- `profile/` (edit returns in plan 02 as `settings/profile`)
- `account-status.tsx`
- `(auth)/verify-email.tsx`

**Client code built on the web backend:**

- `src/lib/axios.ts`, `base-query.ts`, `session.ts`
- `src/constants/api.ts`: limits still in use move to `src/lib/limits.ts`
- `src/hooks/use-event-chat.ts`, `use-bookmarks.ts`, `use-reminders.ts`
- `src/store/api/` except `base-api.ts`, `auth-api.ts` (both rewritten)
- `src/store/slices/bookmark-slice.ts`, `filter-slice.ts`
- `src/components/` folders `chat/`, `events/`, `reviews/`, `settings/`: theme moves into `profile-summary`
- `src/components/profile/avatar-picker.tsx`: rewritten in plan 02

**Types and tests:**

- `src/types/` except `database.ts`: `auth.ts` is replaced by types derived from `database.ts`
- `__tests__/cookie-policy`, `session`, `student-contracts`

**Kept:** pure helpers that import nothing deleted, with their tests:

- `event-time.ts`, `event-status.ts`, `reminder-plan.ts`, `calendar.ts`, `notifications.ts`
- `colors.ts`, `motion.ts`, `cn.ts`

Anything else that imports a deleted module goes too. The list is checked with `npm run validate` after the deletion.

### Environment

`scripts/check-env.cjs` allows:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_KEY`
- `EXPO_PUBLIC_SENTRY_DSN` (optional, must be `https://`)
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (optional, used in plan 02)
- `EXPO_PUBLIC_PROJECT_ROOT`

`EXPO_PUBLIC_API_URL` is removed and now rejected. Jest covers each case.

## Files

**New:**

- `supabase/templates/confirmation.html`, `supabase/templates/recovery.html`
- `scripts/auth-smoke.mjs`
- `src/lib/secure-kv.ts`, `errors.ts`, `sentry.ts`, `limits.ts`
- `src/store/api/profile-api.ts`, `college-api.ts`
- `src/components/ui/coming-soon.tsx`, `src/components/profile/profile-summary.tsx`
- The routes listed above
- Tests in `__tests__/`: `errors`, `secure-kv` (with a mocked `expo-sqlite`), `auth-slice`, `validators` (updated), `environment` (updated)

**Changed:**

- `supabase/config.jsonc`
- `package.json`: packages and `auth:smoke`
- `app.json`
- `metro.config.js`
- `src/lib/supabase.ts`, `validators.ts`
- `src/store/index.ts`, `src/store/slices/auth-slice.ts`, `src/hooks/use-auth.ts`
- `src/app/_layout.tsx`, `(auth)/*`
- `scripts/check-env.cjs`
- `.github/workflows/validate.yml`: env placeholders if needed
- `docs/OPERATIONS.md`: hosted auth checklist, Mailpit, Sentry variables
- `docs/SYSTEM_DESIGN.md`: session storage detail
- `docs/TECH_STACK.md`: removed packages
- `docs/FEATURES.md`: final route names
- `docs/ROADMAP.md`, `AGENTS.md`

**Deleted:** the files in "Deleted" above.

## Progress

- [x] Plan approved
- [x] `config.jsonc` auth settings and templates; codes arrive in Mailpit
- [x] `auth-smoke.mjs` passes against the local stack (17 checks)
- [x] Old web-backend code and packages removed; `npm run validate` passes
- [x] `expo-sqlite` (SQLCipher), `expo-crypto`, `@sentry/react-native` installed; `secure-kv` and its tests
- [x] Supabase client on encrypted storage with PKCE; AsyncStorage session cleanup
- [x] `errors.ts`, base API, auth, profile and college endpoints, auth slice and listener, with tests
- [x] Route groups, guards, welcome, placeholders, three tab bars, profile summary
- [x] Sign-in, sign-up, verify, forgot and reset password, change password, sign-out screens (written; see Handoff for what ran on the emulator)
- [x] Sentry init and scrubbing (unit tested; no DSN, so no live event)
- [x] Env check updated; `npm run doctor` and `npm run export:native` pass
- [x] Dev client rebuilt; Android run of sign-in, roles, restart, sign-out
- [ ] Android run of sign-up, verify, resend countdown, forgot/reset, change password, dark theme, keyboard
- [x] Docs, ROADMAP and AGENTS updated

## Handoff

**Verified on the Android emulator (local stack):** welcome screen; sign-in as organizer, admin and student, each landing on its own tab bar with the right badge and name (no leftover data after switching); kill and reopen stays signed in; sign-out lands on welcome; sign-out works in airplane mode; `auth.db` does not start with `SQLite format 3` (encrypted).

**Not verified:** sign-up form, verify screen and the 60 s resend countdown, forgot and reset screens, change-password screen (the backend side of all three is covered by `auth:smoke`), dark theme, Android keyboard on every form, "No internet connection" text (`adb reverse` keeps the stack reachable even in airplane mode, so test on a real phone or with Wi-Fi off and a LAN URL), "other devices signed out" after a password change, Sentry with a DSN.

**Decisions and why:**
- Welcome is `(public)/index.tsx` (so `/` resolves); not `welcome.tsx`.
- Guards flipping at runtime left the router on "not found", so `useGateRedirect` in `_layout.tsx` replaces to the new home when the gate changes (not on cold start). `unstable_settings.initialRouteName = "(public)"` makes sign-out land on welcome.
- Opening the dev client through its link shows "Page not found" first (the link path is unmatched). Tap "Go home". Not a production issue.
- `getMe` must name the embed `colleges!profiles_college_id_fkey` (three foreign keys exist between the tables). A PostgREST `hint` is free text, so `toAppError` only treats a bare identifier as a stable code.
- Emulator uses `adb reverse tcp:54321 tcp:54321` with `127.0.0.1` in `.env.local`: `10.0.2.2:54321` hung (probably the Windows firewall).
- Sentry upload is off (`disableAutoUpload: true` in `app.json`).
- Colleges picker loads the first 20 matches only (search narrows). Cursor paging is in the API for later.

## Verification

1. `npm run validate`, `npm run db:test` and `npm run db:lint` pass. `npm run doctor` and `npm run export:native` pass.
2. `npm run auth:smoke` passes against the local stack.
3. **On the Android emulator, against the local stack:**
   1. Fresh install: the welcome screen appears, and "Browse events" shows the placeholder.
   2. Sign up: the code arrives in Mailpit. A wrong code is refused, the right one signs you in and lands on student tabs.
   3. Resend is disabled for 60 seconds.
   4. Sign out, then sign in as `organizer@studentsync.test`: organizer tabs and the organizer role badge show, and nothing from the student remains.
   5. Do the same with `admin@`.
   6. Forgot password: the code arrives, the new password works, and the old one is refused.
   7. Change password: a wrong current password is refused, the right one works, and another signed-in session (the smoke script's or a second emulator's) is signed out.
   8. Sign in before confirming: you land on the code screen with a new code.
   9. Airplane mode on the sign-in screen gives "No internet connection". Sign-out in airplane mode still signs out.
   10. Kill and reopen the app: you are still signed in.
   11. `adb shell run-as com.studentsync.mobile cat files/SQLite/auth.db | head -c 16` does not start with `SQLite format 3` (the file is encrypted).
   12. Light and dark themes, and the Android keyboard on every form.
4. Sentry: if a DSN is set, a test error appears with the user ID and no email. Otherwise this check is marked not done.

## You need to

1. **Approve this plan** (and plan 02).
2. **Rebuild the dev client** after the build adds `expo-sqlite`, `expo-crypto` and Sentry: `npm run android`.
3. **Optional for this plan, needed for staging testing:**
   1. **Brevo:** create an account and verify a sender. A domain you own delivers far better than a free mailbox.
   2. **Staging dashboard:** turn on custom SMTP with the Brevo SMTP login, paste the two templates, and set the auth settings from the checklist I add to `docs/OPERATIONS.md`.
4. **Optional:** create a free Sentry project and put its DSN in `.env` as `EXPO_PUBLIC_SENTRY_DSN`.
