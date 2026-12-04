import reducer, {
  initialAuthState,
  noticeSet,
  recoveryFinished,
  recoveryStarted,
  signedIn,
  signedOut,
} from "@/store/slices/auth-slice";

describe("auth slice", () => {
  it("starts loading", () => {
    expect(reducer(undefined, { type: "init" })).toEqual(initialAuthState);
    expect(initialAuthState.status).toBe("loading");
  });

  it("records the signed-in user", () => {
    const s = reducer(initialAuthState, signedIn("u1"));
    expect(s).toMatchObject({ status: "signedIn", userId: "u1" });
  });

  it("clears the user and recovery state on sign-out", () => {
    let s = reducer(initialAuthState, signedIn("u1"));
    s = reducer(s, recoveryStarted());
    s = reducer(s, signedOut());
    expect(s).toMatchObject({ status: "signedOut", userId: null, recovering: false });
  });

  it("keeps a notice across sign-out", () => {
    let s = reducer(initialAuthState, signedIn("u1"));
    s = reducer(s, noticeSet("This account is no longer available."));
    s = reducer(s, signedOut());
    expect(s.notice).toBe("This account is no longer available.");
    s = reducer(s, noticeSet(null));
    expect(s.notice).toBeNull();
  });

  it("holds and releases the recovery flag", () => {
    let s = reducer(initialAuthState, recoveryStarted());
    expect(s.recovering).toBe(true);
    s = reducer(s, recoveryFinished());
    expect(s.recovering).toBe(false);
  });
});
