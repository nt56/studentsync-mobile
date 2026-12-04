// Checks email auth against the LOCAL Supabase stack. Refuses any other URL.
//   npm run db:start && npm run auth:smoke
// Codes are read from Mailpit (http://127.0.0.1:54324). The test user is
// deleted at the end through the Admin API (local secret key).
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(
  execSync("npx supabase status -o json", { encoding: "utf8" }),
);
const url = status.API_URL ?? status.api_url;
const publishable = status.PUBLISHABLE_KEY ?? status.publishable_key ?? status.ANON_KEY;
const secret = status.SECRET_KEY ?? status.secret_key ?? status.SERVICE_ROLE_KEY;
if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error(`Refusing to run against ${url}. Local stack only.`);
  process.exit(1);
}
const mailpit = "http://127.0.0.1:54324";

const mk = (key) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const client = () => mk(publishable);
const admin = mk(secret);

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failures++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function latestCode(email, afterId) {
  for (let i = 0; i < 20; i++) {
    const list = await (await fetch(`${mailpit}/api/v1/messages`)).json();
    const msg = (list.messages ?? []).find(
      (m) => m.To.some((t) => t.Address === email) && m.ID !== afterId && !seen.has(m.ID),
    );
    if (msg) {
      seen.add(msg.ID);
      const full = await (await fetch(`${mailpit}/api/v1/message/${msg.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(full.Text ?? full.HTML ?? "")?.[1];
      if (code) return code;
    }
    await sleep(500);
  }
  throw new Error("No code arrived in Mailpit");
}
const seen = new Set();

const email = `smoke-${Date.now()}@studentsync.test`;
const password = "Smoke1234";
const newPassword = "Smoke5678x";
let userId;

try {
  const a = client();
  const up = await a.auth.signUp({
    email,
    password: "weak",
    options: { data: { first_name: "Smoke", last_name: "Test" } },
  });
  check("weak password is refused", up.error?.code === "weak_password", up.error?.code);

  const signUp = await a.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: "Smoke",
        last_name: "Test",
        gender: "prefer_not_to_say",
        date_of_birth: "2002-05-17",
        phone: "9876543210",
      },
    },
  });
  userId = signUp.data.user?.id;
  check("sign-up creates the user", !signUp.error && !!userId, signUp.error?.message);
  check("sign-up gives no session before confirmation", !signUp.data.session);

  const early = await client().auth.signInWithPassword({ email, password });
  check("sign-in before confirming gives email_not_confirmed", early.error?.code === "email_not_confirmed", early.error?.code);

  const code = await latestCode(email);
  const bad = await client().auth.verifyOtp({ email, token: "000000", type: "email" });
  check("a wrong code is refused", !!bad.error, "accepted");
  const ok = await a.auth.verifyOtp({ email, token: code, type: "email" });
  check("the right code gives a session", !!ok.data.session, ok.error?.message);
  // Supabase skips the current-password check for a session that started
  // from a typed code (every app sign-up). This records that behaviour: the
  // app's changePassword checks the current password itself because of it.
  // If this starts failing, Supabase now checks it and the app's extra step
  // can go.
  const otpChange = await a.auth.updateUser({ password: "Otp12345x", current_password: "Nope12345" });
  check(
    "a code session skips Supabase's current-password check (the app checks it)",
    !otpChange.error,
    otpChange.error?.code,
  );
  if (!otpChange.error) await a.auth.updateUser({ password });
  // How the app checks it: a password sign-in with the wrong one is refused.
  const appCheck = await client().auth.signInWithPassword({ email, password: "Nope12345" });
  check("the app's current-password check refuses a wrong one", appCheck.error?.code === "invalid_credentials", appCheck.error?.code);

  const wrong = await client().auth.signInWithPassword({ email, password: "Wrong1234" });
  check("wrong password gives invalid_credentials", wrong.error?.code === "invalid_credentials", wrong.error?.code);

  const b = client();
  const si = await b.auth.signInWithPassword({ email, password });
  check("sign-in works", !!si.data.session, si.error?.message);
  const prof = await b.from("profiles").select("id, first_name, last_name, role").eq("id", userId).single();
  check("own profile is readable as a student", prof.data?.role === "student" && prof.data?.first_name === "Smoke", prof.error?.message);
  const priv = await b.from("profile_private").select("email, phone, gender, date_of_birth").eq("profile_id", userId).single();
  check(
    "sign-up metadata reached profile_private",
    priv.data?.gender === "prefer_not_to_say" && priv.data?.phone === "9876543210" && priv.data?.date_of_birth === "2002-05-17",
    JSON.stringify(priv.error ?? priv.data),
  );

  // Profile save (update_my_profile) and avatar files through the real APIs.
  const save = (args) =>
    b.rpc("update_my_profile", {
      p_first_name: "Smokey",
      p_last_name: "Tester",
      p_college_id: null,
      p_phone: "+91 98765 43210",
      p_gender: "other",
      p_date_of_birth: "2001-02-03",
      p_bio: "Hello",
      ...args,
    });
  const saved = await save({});
  check("update_my_profile saves", !saved.error, saved.error?.message);
  const after = await b.from("profile_private").select("phone, gender, bio").eq("profile_id", userId).single();
  check("the save reached profile_private", after.data?.gender === "other" && after.data?.bio === "Hello", JSON.stringify(after.data));
  const tooYoung = await save({ p_date_of_birth: new Date().toISOString().slice(0, 10) });
  check("an under-16 save gives VALIDATION over HTTP 400", tooYoung.error?.hint === "VALIDATION" && tooYoung.status === 400, `${tooYoung.status} ${tooYoung.error?.hint}`);
  const anonSave = await client().rpc("update_my_profile", {
    p_first_name: "X", p_last_name: "Y", p_college_id: null, p_phone: "9876543210",
    p_gender: "other", p_date_of_birth: "2001-02-03", p_bio: "",
  });
  check("a signed-out visitor cannot call update_my_profile", !!anonSave.error, "accepted");

  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
  const avatars = b.storage.from("avatars");
  const mine = `${userId}/smoke.jpg`;
  const up1 = await avatars.upload(mine, jpeg, { contentType: "image/jpeg", upsert: false });
  check("an avatar uploads into your own folder", !up1.error, up1.error?.message);
  const setPath = await b.from("profiles").update({ avatar_path: mine }).eq("id", userId).select("avatar_path");
  check("avatar_path points at it", setPath.data?.[0]?.avatar_path === mine, setPath.error?.message);
  const publicUrl = avatars.getPublicUrl(mine).data.publicUrl;
  const fetched = await fetch(publicUrl);
  check("the public URL serves it without a token", fetched.ok, String(fetched.status));
  const other = await avatars.upload(`20000000-0000-4000-8000-000000000001/evil.jpg`, jpeg, { contentType: "image/jpeg" });
  check("uploading into another user's folder is refused", !!other.error, "accepted");
  const overwrite = await avatars.upload(mine, jpeg, { contentType: "image/jpeg", upsert: true });
  check("overwriting a file is refused (no update policy)", !!overwrite.error, "accepted");
  const text = await avatars.upload(`${userId}/note.txt`, new TextEncoder().encode("hi"), { contentType: "text/plain" });
  check("a non-image is refused by the bucket", !!text.error, "accepted");
  await b.from("profiles").update({ avatar_path: null }).eq("id", userId);
  const removed = await avatars.remove([mine]);
  check("you can delete your own avatar file", !removed.error && removed.data?.length === 1, JSON.stringify(removed.error ?? removed.data));

  // Reset by code.
  const c = client();
  const rr = await c.auth.resetPasswordForEmail(email);
  check("reset request is accepted", !rr.error, rr.error?.message);
  await sleep(1000);
  const rcode = await latestCode(email);
  const rv = await c.auth.verifyOtp({ email, token: rcode, type: "recovery" });
  check("recovery code gives a session", !!rv.data.session, rv.error?.message);
  const set = await c.auth.updateUser({ password: newPassword });
  check("recovery session can set a new password", !set.error, set.error?.message);

  // Change password needs the current password.
  const d = client();
  await d.auth.signInWithPassword({ email, password: newPassword });
  const badChange = await d.auth.updateUser({ password: "Another1234", current_password: "Nope12345" });
  check(
    "wrong current_password gives current_password_invalid",
    badChange.error?.code === "current_password_invalid",
    badChange.error?.code ?? "accepted",
  );
  const goodChange = await d.auth.updateUser({ password, current_password: newPassword });
  check("right current_password is accepted", !goodChange.error, goodChange.error?.message);
  const oldPw = await client().auth.signInWithPassword({ email, password: newPassword });
  check("the old password no longer works", !!oldPw.error, "still works");
} catch (err) {
  console.error(err);
  failures++;
} finally {
  if (userId) {
    const del = await admin.auth.admin.deleteUser(userId);
    check("test user deleted", !del.error, del.error?.message);
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
