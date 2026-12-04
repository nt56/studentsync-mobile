import { toApiResult } from "@/lib/errors";
import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";
import { baseApi } from "./base-api";

export type UserRole = Database["public"]["Enums"]["user_role"];

export interface Me {
  id: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  email: string | null;
  avatarPath: string | null;
  college: { id: string; name: string } | null;
  deleted: boolean;
}

export const profileApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** `null` means the profile row is gone: the app treats the account as deleted. */
    getMe: build.query<Me | null, string>({
      async queryFn(userId) {
        const { data, error } = await supabase
          .from("profiles")
          .select(
            "id, role, first_name, last_name, avatar_path, deleted_at, colleges!profiles_college_id_fkey(id, name), profile_private(email)",
          )
          .eq("id", userId)
          .maybeSingle();
        if (error) return toApiResult(error);
        if (!data) return { data: null };
        return {
          data: {
            id: data.id,
            role: data.role,
            firstName: data.first_name,
            lastName: data.last_name,
            email: data.profile_private?.email ?? null,
            avatarPath: data.avatar_path,
            college: data.colleges
              ? { id: data.colleges.id, name: data.colleges.name }
              : null,
            deleted: data.deleted_at !== null,
          },
        };
      },
      providesTags: ["Me"],
    }),
  }),
});

export const { useGetMeQuery } = profileApi;
