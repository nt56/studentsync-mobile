import { useMe } from "@/hooks/use-auth";
import { isProfileComplete } from "@/lib/profile";
import { useAppSelector } from "@/store/hooks";
import type { Href } from "expo-router";
import { useEffect, useState } from "react";

// Longest we keep the splash screen while the profile loads.
const PROFILE_TIMEOUT_MS = 15_000;

/** Which part of the app the signed-in (or not) person may see. */
export type Gate =
  | "loading"
  | "signedOut"
  | "problem"
  | "incomplete"
  | "student"
  | "organizer"
  | "admin";

export function useGate(): Gate {
  const { status, recovering } = useAppSelector((s) => s.auth);
  const { data: me, isLoading, isUninitialized } = useMe();
  const [timedOut, setTimedOut] = useState(false);

  const waiting =
    status === "signedIn" && !recovering && !me && (isLoading || isUninitialized);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setTimedOut(true), PROFILE_TIMEOUT_MS);
    return () => {
      clearTimeout(t);
      setTimedOut(false);
    };
  }, [waiting]);

  let gate: Gate;
  if (status === "loading") gate = "loading";
  else if (status === "signedOut" || recovering) gate = "signedOut";
  // A loaded profile wins over a failed background refetch (offline, app
  // brought back to the front): the person keeps using the app.
  else if (me && !me.deleted) gate = isProfileComplete(me) ? me.role : "incomplete";
  else if (waiting) gate = timedOut ? "problem" : "loading";
  else gate = "problem";

  // After the first launch, "loading" only means the profile is on its way
  // (just signed in). Keep the current screens until it arrives: hiding every
  // group at once would leave the router on "not found".
  const [settled, setSettled] = useState<Gate>("loading");
  if (gate !== "loading" && gate !== settled) setSettled(gate);
  return gate === "loading" ? settled : gate;
}

export const GATE_HOME: Record<Exclude<Gate, "loading">, Href> = {
  signedOut: "/",
  problem: "/account-problem",
  incomplete: "/complete-profile",
  student: "/home",
  organizer: "/organize/dashboard",
  admin: "/admin/dashboard",
};

