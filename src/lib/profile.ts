import type { ProfileForm } from "@/lib/validators";

/** The profile fields these helpers need (a subset of `Me`). */
export interface ProfileFields {
  firstName: string;
  lastName: string;
  phone: string | null;
  gender: ProfileForm["gender"] | null;
  dateOfBirth: string | null;
  bio: string | null;
  college: { id: string; name: string } | null;
}

/**
 * Sign-up asks for gender, date of birth and phone. Google and GitHub don't,
 * so those accounts start incomplete and see only the complete-profile screen
 * until these are set. That screen is also where the 16+ rule reaches them.
 */
export function isProfileComplete(me: ProfileFields): boolean {
  return !!me.phone?.trim() && !!me.gender && !!me.dateOfBirth;
}

/** Form values from the saved profile. Missing values become "" for inputs. */
export function profileFormDefaults(me: ProfileFields): ProfileForm {
  return {
    firstName: me.firstName,
    lastName: me.lastName,
    phone: me.phone ?? "",
    // `undefined` shows the Select's placeholder; zod requires a choice.
    gender: me.gender ?? (undefined as unknown as ProfileForm["gender"]),
    dateOfBirth: me.dateOfBirth ?? "",
    bio: me.bio ?? "",
    collegeId: me.college?.id ?? "",
  };
}
