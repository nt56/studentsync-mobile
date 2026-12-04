import { LIMITS } from "@/lib/limits";
import { z } from "zod";

function phoneDigits(value: string): number {
  return value.replace(/\D/g, "").length;
}

/**
 * The same rule as the database (profile_private_phone_format): digits,
 * spaces, dashes and brackets with an optional leading +, 10 to 15 digits,
 * at most 20 characters. Anything looser is silently dropped by the sign-up
 * trigger or refused on save.
 */
export function isValidPhone(value: string): boolean {
  const v = value.trim();
  const n = phoneDigits(v);
  return /^\+?[0-9 ()-]+$/.test(v) && n >= 10 && n <= 15 && v.length <= 20;
}

/** Same rule as the database auth settings: min 8, lower, upper, digit. */
const passwordField = z
  .string()
  .min(8, "At least 8 characters")
  .max(100, "At most 100 characters")
  .regex(/[a-z]/, "Add a lowercase letter")
  .regex(/[A-Z]/, "Add an uppercase letter")
  .regex(/\d/, "Add a number");

/** The server rejects anyone under 16. */
function isAtLeast16(value: string): boolean {
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return false;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 16);
  return dob <= cutoff;
}

export const GENDERS = [
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
  { label: "Other", value: "other" },
  { label: "Prefer not to say", value: "prefer_not_to_say" },
] as const;
const genderField = z.enum(["male", "female", "other", "prefer_not_to_say"], {
  error: "Choose a gender",
});

// ---------------------------------------------------------------- auth forms

export const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
export type SignInForm = z.infer<typeof signInSchema>;

export const signUpSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, "At least 2 characters")
      .max(50, "At most 50 characters"),
    lastName: z
      .string()
      .trim()
      .min(2, "At least 2 characters")
      .max(50, "At most 50 characters"),
    email: z.email("Enter a valid email address"),
    password: passwordField,
    confirmPassword: z.string().min(1, "Confirm your password"),
    gender: genderField,
    dateOfBirth: z
      .string()
      .min(1, "Date of birth is required")
      .refine(isAtLeast16, "You must be at least 16 years old"),
    phone: z
      .string()
      .trim()
      .min(1, "Phone number is required")
      .refine(isValidPhone, "Enter 10-15 digits"),
    collegeId: z.string().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
export type SignUpForm = z.infer<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid email address"),
});
export type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>;

export const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type CodeForm = z.infer<typeof codeSchema>;

export const resetPasswordSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
export type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  // The server enforces this too — don't let the user discover it via a 400.
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "New password must be different from your current one",
    path: ["newPassword"],
  });
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

// ------------------------------------------------------------- profile form

const nameField = z
  .string()
  .trim()
  .min(2, "At least 2 characters")
  .max(50, "At most 50 characters");

/**
 * Edit profile and complete-profile. Gender, date of birth and phone are
 * required: they make a profile complete (src/lib/profile.ts), and
 * update_my_profile refuses a save without them. "" on collegeId means none.
 */
export const profileSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  gender: genderField,
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .refine(isAtLeast16, "You must be at least 16 years old"),
  phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .refine(isValidPhone, "Enter 10-15 digits"),
  bio: z.string().trim().max(LIMITS.BIO, `At most ${LIMITS.BIO} characters`),
  collegeId: z.string(),
});
export type ProfileForm = z.infer<typeof profileSchema>;
