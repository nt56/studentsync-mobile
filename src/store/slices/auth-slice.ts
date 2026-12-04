import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type AuthStatus = "loading" | "signedOut" | "signedIn";

export interface AuthState {
  status: AuthStatus;
  userId: string | null;
  /** A recovery session exists but the new password isn't set yet. */
  recovering: boolean;
  /** One-line message shown on the sign-in screen, e.g. "account removed". */
  notice: string | null;
}

export const initialAuthState: AuthState = {
  status: "loading",
  userId: null,
  recovering: false,
  notice: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState: initialAuthState,
  reducers: {
    signedIn(state, action: PayloadAction<string>) {
      state.status = "signedIn";
      state.userId = action.payload;
    },
    // Everything resets except a pending notice.
    signedOut(state) {
      return {
        ...initialAuthState,
        status: "signedOut" as const,
        notice: state.notice,
      };
    },
    noticeSet(state, action: PayloadAction<string | null>) {
      state.notice = action.payload;
    },
    recoveryStarted(state) {
      state.recovering = true;
    },
    recoveryFinished(state) {
      state.recovering = false;
    },
  },
});

export const {
  signedIn,
  signedOut,
  noticeSet,
  recoveryStarted,
  recoveryFinished,
} = authSlice.actions;
export default authSlice.reducer;
