import { isProfileComplete, profileFormDefaults, type ProfileFields } from "@/lib/profile";
import { isValidPhone, profileSchema } from "@/lib/validators";

const complete: ProfileFields = {
  firstName: "Ada",
  lastName: "Lovelace",
  phone: "+91 98765 43210",
  gender: "female",
  dateOfBirth: "2000-01-15",
  bio: null,
  college: { id: "c1", name: "Northfield" },
};

describe("isProfileComplete", () => {
  it("needs phone, gender and date of birth", () => {
    expect(isProfileComplete(complete)).toBe(true);
    expect(isProfileComplete({ ...complete, phone: null })).toBe(false);
    expect(isProfileComplete({ ...complete, phone: "  " })).toBe(false);
    expect(isProfileComplete({ ...complete, gender: null })).toBe(false);
    expect(isProfileComplete({ ...complete, dateOfBirth: null })).toBe(false);
  });

  it("does not need a college, bio or last name", () => {
    expect(isProfileComplete({ ...complete, college: null, bio: null, lastName: "" })).toBe(true);
  });

  it("treats a fresh Google account as incomplete", () => {
    expect(
      isProfileComplete({
        firstName: "Ada",
        lastName: "",
        phone: null,
        gender: null,
        dateOfBirth: null,
        bio: null,
        college: null,
      }),
    ).toBe(false);
  });
});

describe("profileFormDefaults", () => {
  it("fills inputs from the saved profile, with empty strings for gaps", () => {
    expect(profileFormDefaults({ ...complete, phone: null, college: null })).toEqual({
      firstName: "Ada",
      lastName: "Lovelace",
      phone: "",
      gender: "female",
      dateOfBirth: "2000-01-15",
      bio: "",
      collegeId: "",
    });
  });
});

describe("profileSchema", () => {
  const valid = profileFormDefaults(complete);

  it("accepts a complete profile", () => {
    expect(profileSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["firstName", "A"],
    ["lastName", "B"],
    ["phone", ""],
    ["phone", "12345"],
    ["dateOfBirth", ""],
    ["bio", "x".repeat(501)],
  ])("refuses %s = %j", (key, value) => {
    const result = profileSchema.safeParse({ ...valid, [key]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path[0]).toBe(key);
  });

  it("refuses someone under 16", () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 15);
    const result = profileSchema.safeParse({ ...valid, dateOfBirth: d.toISOString().slice(0, 10) });
    expect(result.success).toBe(false);
  });

  it("requires a gender, with a message a person can read", () => {
    const result = profileSchema.safeParse({ ...valid, gender: undefined });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Choose a gender");
  });
});

describe("isValidPhone matches the database rule", () => {
  it.each(["9876543210", "+91 98765 43210", "+1 (555) 010-9999", "020-7946-0958"])(
    "accepts %s",
    (phone) => expect(isValidPhone(phone)).toBe(true),
  );
  it.each([
    "12345", // too few digits
    "1234567890123456", // too many digits
    "98765.43210", // the database refuses dots
    "call 9876543210", // letters
    "91+9876543210", // + only at the start
    "+91 (987) 654-3210 x1", // longer than 20 characters
  ])("refuses %s", (phone) => expect(isValidPhone(phone)).toBe(false));
});
