import * as Crypto from "expo-crypto";

import { AVATAR_BUCKET, newAvatarPath } from "@/lib/avatar";
import { attempt, toApiResult } from "@/lib/errors";
import { supabase } from "@/lib/supabase";
import type { ProfileForm } from "@/lib/validators";
import type { Database } from "@/types/database";
import { baseApi } from "./base-api";

export type UserRole = Database["public"]["Enums"]["user_role"];
export type Gender = Database["public"]["Enums"]["gender"];

export interface Me {
  id: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  email: string | null;
  avatarPath: string | null;
  college: { id: string; name: string } | null;
  phone: string | null;
  gender: Gender | null;
  dateOfBirth: string | null;
  bio: string | null;
  /** Signed up with email and password. Google/GitHub-only accounts have none. */
  hasPassword: boolean;
  deleted: boolean;
}

export const profileApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** `null` means the profile row is gone: the app treats the account as deleted. */
    getMe: build.query<Me | null, string>({
      queryFn: (userId) =>
        attempt(async () => {
          const { data, error } = await supabase
            .from("profiles")
            .select(
              "id, role, first_name, last_name, avatar_path, deleted_at, colleges!profiles_college_id_fkey(id, name), profile_private(email, phone, gender, date_of_birth, bio)",
            )
            .eq("id", userId)
            .maybeSingle();
          if (error) return toApiResult(error);
          if (!data) return { data: null };
          // Read from the stored session: no network call.
          const { data: auth } = await supabase.auth.getSession();
          const providers = (auth.session?.user.app_metadata.providers ?? []) as string[];
          const p = data.profile_private;
          return {
            data: {
              id: data.id,
              role: data.role,
              firstName: data.first_name,
              lastName: data.last_name,
              email: p?.email ?? null,
              avatarPath: data.avatar_path,
              college: data.colleges
                ? { id: data.colleges.id, name: data.colleges.name }
                : null,
              phone: p?.phone ?? null,
              gender: p?.gender ?? null,
              dateOfBirth: p?.date_of_birth ?? null,
              bio: p?.bio ?? null,
              hasPassword: providers.includes("email"),
              deleted: data.deleted_at !== null,
            },
          };
        }),
      providesTags: ["Me"],
    }),

    /** One RPC, one transaction: profiles and profile_private change together. */
    updateProfile: build.mutation<null, ProfileForm>({
      queryFn: (form) =>
        attempt(async () => {
          const { error } = await supabase.rpc("update_my_profile", {
            p_first_name: form.firstName.trim(),
            p_last_name: form.lastName.trim(),
            // The generated types mark every argument as required text; the
            // function takes null for "no college".
            p_college_id: (form.collegeId || null) as string,
            p_phone: form.phone.trim(),
            p_gender: form.gender,
            p_date_of_birth: form.dateOfBirth,
            p_bio: form.bio.trim(),
          });
          return error ? toApiResult(error) : { data: null };
        }),
      invalidatesTags: ["Me"],
    }),

    /**
     * Uploads a prepared JPEG (see prepareAvatar), points the profile at it,
     * then deletes the previous file. Deleting is best effort: a leftover file
     * costs a few KB and is cleaned up by an outbox job from Phase 4.
     */
    setAvatar: build.mutation<
      null,
      { userId: string; uri: string; previousPath: string | null }
    >({
      queryFn: ({ userId, uri, previousPath }) =>
        attempt(async () => {
          const path = newAvatarPath(userId, Crypto.randomUUID());
          // Supabase's React Native guide: upload an ArrayBuffer, not a Blob.
          const body = await (await fetch(uri)).arrayBuffer();
          const bucket = supabase.storage.from(AVATAR_BUCKET);

          const uploaded = await bucket.upload(path, body, {
            contentType: "image/jpeg",
            upsert: false,
          });
          if (uploaded.error) return toApiResult(uploaded.error);

          const { error } = await supabase
            .from("profiles")
            .update({ avatar_path: path })
            .eq("id", userId);
          if (error) {
            await bucket.remove([path]).catch(() => {});
            return toApiResult(error);
          }

          if (previousPath) await bucket.remove([previousPath]).catch(() => {});
          return { data: null };
        }),
      invalidatesTags: ["Me"],
    }),

    removeAvatar: build.mutation<null, { userId: string; previousPath: string | null }>({
      queryFn: ({ userId, previousPath }) =>
        attempt(async () => {
          const { error } = await supabase
            .from("profiles")
            .update({ avatar_path: null })
            .eq("id", userId);
          if (error) return toApiResult(error);
          if (previousPath) {
            await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]).catch(() => {});
          }
          return { data: null };
        }),
      invalidatesTags: ["Me"],
    }),
  }),
});

export const {
  useGetMeQuery,
  useUpdateProfileMutation,
  useSetAvatarMutation,
  useRemoveAvatarMutation,
} = profileApi;
