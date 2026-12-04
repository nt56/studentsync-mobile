const mockStore = new Map<string, string>();
const mockRows = new Map<string, string>();
let mockCipher: { cipher_version: string } | null = { cipher_version: "4.5.0" };
let mockKeyThrows = false;
const mockExec = jest.fn(async (_sql: string) => {});
const mockDelete = jest.fn(async (_n: string) => {});

jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => {
    if (mockKeyThrows) throw new Error("Keystore unavailable");
    return mockStore.get(k) ?? null;
  },
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => {
    mockKeyThrows = false;
    mockStore.delete(k);
  },
}));
jest.mock("expo-crypto", () => ({
  getRandomBytes: (n: number) => new Uint8Array(n).fill(171),
}));
jest.mock("expo-sqlite", () => ({
  deleteDatabaseAsync: (n: string) => mockDelete(n),
  openDatabaseAsync: async () => ({
    closeAsync: async () => {},
    execAsync: mockExec,
    getFirstAsync: async (sql: string, key?: string) =>
      sql.includes("cipher_version")
        ? mockCipher
        : mockRows.has(key!)
          ? { value: mockRows.get(key!) }
          : null,
    runAsync: async (sql: string, a: string, b?: string) => {
      if (sql === "DELETE FROM kv") mockRows.clear();
      else if (sql.startsWith("DELETE")) mockRows.delete(a);
      else mockRows.set(a, b!);
    },
  }),
}));

import { clearSecureKv, resetSecureKvForTests, secureKv } from "@/lib/secure-kv";

beforeEach(() => {
  mockStore.clear();
  mockRows.clear();
  mockCipher = { cipher_version: "4.5.0" };
  mockKeyThrows = false;
  mockExec.mockReset();
  mockExec.mockImplementation(async () => {});
  mockDelete.mockClear();
  resetSecureKvForTests();
});

it("creates a key, sets it on the database and stores values", async () => {
  await secureKv.setItem("a", "1");
  expect(await secureKv.getItem("a")).toBe("1");
  const key = mockStore.get("studentsync.auth-db-key")!;
  expect(key).toMatch(/^[0-9a-f]{64}$/);
  expect(mockExec).toHaveBeenCalledWith(`PRAGMA key = "x'${key}'"`);
  await secureKv.removeItem("a");
  expect(await secureKv.getItem("a")).toBeNull();
});

it("deletes an unreadable old database when the key is missing", async () => {
  await secureKv.getItem("a");
  expect(mockDelete).toHaveBeenCalledWith("auth.db");
});

it("keeps the database when the key exists", async () => {
  mockStore.set("studentsync.auth-db-key", "ab".repeat(32));
  await secureKv.getItem("a");
  expect(mockDelete).not.toHaveBeenCalled();
});

it("refuses to run without SQLCipher", async () => {
  mockCipher = null;
  await expect(secureKv.setItem("a", "1")).rejects.toThrow(/SQLCipher/);
  expect(mockRows.size).toBe(0);
});

it("starts clean when the Keystore can't be read, instead of failing forever", async () => {
  mockKeyThrows = true;
  await secureKv.setItem("a", "1");
  expect(mockDelete).toHaveBeenCalledWith("auth.db");
  expect(mockStore.get("studentsync.auth-db-key")).toMatch(/^[0-9a-f]{64}$/);
});

it("rebuilds a broken database once, then gives up", async () => {
  mockStore.set("studentsync.auth-db-key", "ab".repeat(32));
  mockExec.mockImplementation(async (sql: string) => {
    if (sql.startsWith("CREATE")) throw new Error("disk I/O error");
  });
  await expect(secureKv.getItem("a")).rejects.toThrow(/disk/);
  expect(mockDelete).toHaveBeenCalledTimes(1);
});

it("clears every stored value", async () => {
  await secureKv.setItem("a", "1");
  await secureKv.setItem("b", "2");
  await clearSecureKv();
  expect(await secureKv.getItem("a")).toBeNull();
  expect(await secureKv.getItem("b")).toBeNull();
});
