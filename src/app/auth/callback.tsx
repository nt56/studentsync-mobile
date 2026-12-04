import { Spinner } from "@/components/ui/states";
import { GATE_HOME, useGate } from "@/hooks/use-gate";
import { useRouter } from "expo-router";
import { useEffect } from "react";

/**
 * GitHub's browser hands back to studentsync://auth/callback. The in-app
 * browser session reads that URL itself (see signInWithGitHub); this route
 * only exists so the same link never shows "not found". It steps back to
 * where the person was (or their home); a finished sign-in then moves the
 * app on its own.
 */
export default function AuthCallback() {
  const router = useRouter();
  const gate = useGate();
  useEffect(() => {
    if (gate === "loading") return;
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace(GATE_HOME[gate]);
    }, 0);
    return () => clearTimeout(t);
  }, [router, gate]);
  return <Spinner />;
}
