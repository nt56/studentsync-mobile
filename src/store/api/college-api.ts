import { toApiResult } from "@/lib/errors";
import { LIMITS } from "@/lib/limits";
import { supabase } from "@/lib/supabase";
import { baseApi } from "./base-api";

export interface College {
  id: string;
  name: string;
  location: string | null;
}

export const collegeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** Pending and verified colleges show; rejected ones never do. */
    searchColleges: build.query<
      { items: College[]; nextCursor: number | null },
      { search?: string; cursor?: number }
    >({
      async queryFn({ search, cursor = 0 }) {
        let q = supabase
          .from("colleges")
          .select("id, name, location")
          .neq("status", "rejected")
          .order("name")
          .range(cursor, cursor + LIMITS.PAGE - 1);
        const term = search?.trim().replace(/[%_,()]/g, " ");
        if (term) q = q.ilike("name", `%${term}%`);
        const { data, error } = await q;
        if (error) return toApiResult(error);
        return {
          data: {
            items: data,
            nextCursor: data.length === LIMITS.PAGE ? cursor + LIMITS.PAGE : null,
          },
        };
      },
      providesTags: ["College"],
    }),
  }),
});

export const { useSearchCollegesQuery } = collegeApi;
