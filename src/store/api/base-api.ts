import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";
import type { AppError } from "@/lib/errors";

// No HTTP layer of our own: every endpoint is a `queryFn` that calls supabase-js
// and returns `{ data }` or `{ error: AppError }`.
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: fakeBaseQuery<AppError>(),
  refetchOnFocus: true,
  refetchOnReconnect: true,
  tagTypes: ["Me", "College"],
  endpoints: () => ({}),
});
