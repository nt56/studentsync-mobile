import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as SQLite from "expo-sqlite";

const DB_NAME = "auth.db";
const KEY_NAME = "studentsync.auth-db-key";

/**
 * The auth session (access + refresh token) lives in an encrypted SQLite file.
 *
 *   SecureStore (Android Keystore / iOS Keychain)  ->  32-byte random key
 *   SQLCipher                                      ->  encrypts auth.db with that key
 *
 * Whoever holds the refresh token is the user until sign-out, so a copy of the
 * app's files (a backup, a rooted phone) must not be enough to read it.
 */
async function readKey(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY_NAME);
  } catch {
    // The Keystore entry can't be read (for example after the phone's lock
    // screen was removed). The old file is unreadable without it, so treat it
    // like a missing key: start clean and signed out instead of failing forever.
    await SecureStore.deleteItemAsync(KEY_NAME).catch(() => {});
    return null;
  }
}

async function open(rebuilt = false): Promise<SQLite.SQLiteDatabase> {
  let key = await readKey();
  if (!key) {
    // No key: either a first launch, or the database came from a backup restored
    // onto another phone (the Keystore key never leaves the device). Either way
    // the old file is unreadable, so start clean and signed out.
    await SQLite.deleteDatabaseAsync(DB_NAME).catch(() => {});
    key = Array.from(Crypto.getRandomBytes(32), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    await SecureStore.setItemAsync(KEY_NAME, key);
  }

  const db = await SQLite.openDatabaseAsync(DB_NAME);
  // Without SQLCipher in the binary `PRAGMA key` is silently ignored and the
  // file would be plain text, so refuse to continue.
  const cipher = await db.getFirstAsync<{ cipher_version: string }>(
    "PRAGMA cipher_version",
  );
  if (cipher == null) {
    await db.closeAsync();
    throw new Error("SQLCipher is not available: refusing to store the session unencrypted.");
  }
  await db.execAsync(`PRAGMA key = "x'${key}'"`);
  try {
    await db.execAsync(
      "CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    );
  } catch (err) {
    // Wrong key or damaged file: the old session is gone either way. Rebuild
    // once; if a fresh file fails too (disk full, read-only), give up.
    await db.closeAsync();
    if (rebuilt) throw err;
    await SQLite.deleteDatabaseAsync(DB_NAME);
    return open(true);
  }
  return db;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
function getDb() {
  dbPromise ??= open().catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

/** The storage interface supabase-js expects. */
export const secureKv = {
  async getItem(key: string): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM kv WHERE key = ?",
      key,
    );
    return row?.value ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    const db = await getDb();
    await db.runAsync("INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)", key, value);
  },
  async removeItem(key: string): Promise<void> {
    const db = await getDb();
    await db.runAsync("DELETE FROM kv WHERE key = ?", key);
  },
};

/**
 * Forgets everything stored, i.e. the session. The last resort of sign-out
 * when supabase-js could not remove the session itself.
 */
export async function clearSecureKv(): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM kv");
}

/** Test helper: forget the open database. */
export function resetSecureKvForTests() {
  dbPromise = null;
}
