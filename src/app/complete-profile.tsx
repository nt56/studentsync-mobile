import { AuthShell } from "@/components/auth/auth-shell";
import { ProfileFormView } from "@/components/profile/profile-form";
import { ErrorState, Spinner } from "@/components/ui/states";
import { useMe, useSignOut } from "@/hooks/use-auth";
import { Pressable, Text } from "react-native";

/**
 * The only screen an account without gender, date of birth or phone can open
 * (Google and GitHub don't provide them). Saving moves the app to the tabs.
 */
export default function CompleteProfile() {
  const { data: me, isLoading, isError, refetch } = useMe();
  const { signOut, isSigningOut } = useSignOut();

  if (isLoading) return <Spinner />;
  if (!me) return <ErrorState message="Couldn't load your profile." onRetry={refetch} />;

  return (
    <AuthShell
      title="Finish your profile"
      subtitle="A few details before you start. You must be at least 16."
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={isSigningOut}
          onPress={() => void signOut()}
        >
          <Text className="text-sm font-semibold text-primary">
            {isSigningOut ? "Signing out…" : "Sign out"}
          </Text>
        </Pressable>
      }
    >
      {isError ? (
        <Text className="text-center text-xs text-muted-foreground">
          Showing saved details. Check your connection.
        </Text>
      ) : null}
      <ProfileFormView me={me} mode="complete" />
    </AuthShell>
  );
}
