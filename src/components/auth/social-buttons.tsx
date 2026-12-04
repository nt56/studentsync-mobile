import { FormError } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import type { AppError } from "@/lib/errors";
import {
  googleSignInEnabled,
  useSignInWithGitHubMutation,
  useSignInWithGoogleMutation,
} from "@/store/api/auth-api";
import { useState } from "react";
import { Text, View } from "react-native";

/**
 * "Continue with Google / GitHub". Success needs no navigation: the auth
 * listener flips the guards (to complete-profile for a new account).
 * Backing out of either sheet returns quietly.
 */
export function SocialButtons({ divider = true }: { divider?: boolean }) {
  const [google, { isLoading: googleBusy }] = useSignInWithGoogleMutation();
  const [github, { isLoading: githubBusy }] = useSignInWithGitHubMutation();
  const [error, setError] = useState("");
  const busy = googleBusy || githubBusy;

  async function run(signIn: () => Promise<unknown>) {
    setError("");
    try {
      await signIn();
    } catch (err) {
      setError((err as AppError).message);
    }
  }

  return (
    <View className="gap-3">
      {divider ? (
        <View className="flex-row items-center gap-3">
          <View className="h-px flex-1 bg-border" />
          <Text className="text-xs text-muted-foreground">or</Text>
          <View className="h-px flex-1 bg-border" />
        </View>
      ) : null}
      {/* Hidden when no Google client ID is configured for this build. */}
      {googleSignInEnabled ? (
        <Button
          label="Continue with Google"
          icon="google"
          variant="outline"
          size="lg"
          loading={googleBusy}
          disabled={busy}
          onPress={() => void run(() => google().unwrap())}
        />
      ) : null}
      <Button
        label="Continue with GitHub"
        icon="github"
        variant="outline"
        size="lg"
        loading={githubBusy}
        disabled={busy}
        onPress={() => void run(() => github().unwrap())}
      />
      <FormError message={error} />
    </View>
  );
}
