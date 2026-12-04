import { Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { OptionGroup } from "@/components/ui/option-group";
import { ErrorState, Spinner } from "@/components/ui/states";
import { useMe, useSignOut } from "@/hooks/use-auth";
import { avatarUrl } from "@/lib/avatar";
import { useAppearance } from "@/providers/theme-provider";
import type { UserRole } from "@/store/api/profile-api";
import { useRouter } from "expo-router";
import { Alert, ScrollView, Text, View } from "react-native";

const ROLE_LABEL: Record<UserRole, string> = {
  student: "Campus Student",
  organizer: "Event Organizer",
  admin: "Administrator",
};

/** The profile tab, shared by all three roles. */
export function ProfileSummary() {
  const router = useRouter();
  const { data: me, isLoading, refetch } = useMe();
  const { signOut, isSigningOut } = useSignOut();
  const { appearance, setAppearance } = useAppearance();

  if (isLoading) return <Spinner />;
  // A cached profile stays on screen if a background refresh fails.
  if (!me) return <ErrorState onRetry={refetch} />;

  const name = `${me.firstName} ${me.lastName}`.trim();

  function confirmSignOut() {
    Alert.alert("Sign out?", "You will need to sign in again.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut() },
    ]);
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4"
    >
      <Card className="items-center gap-3 p-6">
        <Avatar uri={avatarUrl(me.avatarPath)} name={name} size={88} />
        <View className="items-center gap-1">
          <Text className="text-xl font-bold text-foreground">{name}</Text>
          {me.email ? (
            <Text className="text-sm text-muted-foreground">{me.email}</Text>
          ) : null}
          {me.college ? (
            <Text className="text-sm text-muted-foreground">{me.college.name}</Text>
          ) : null}
        </View>
        <Badge label={ROLE_LABEL[me.role]} tone="primary" className="self-center" />
      </Card>

      <Card className="gap-3 p-4">
        <CardTitle>Appearance</CardTitle>
        <OptionGroup
          label="Theme"
          options={["system", "light", "dark"] as const}
          value={appearance}
          onChange={setAppearance}
          formatLabel={(v) => v.charAt(0).toUpperCase() + v.slice(1)}
        />
      </Card>

      <Card className="gap-3 p-4">
        <CardTitle>Account</CardTitle>
        <Button
          label="Edit profile"
          icon="account-edit-outline"
          variant="outline"
          onPress={() => router.push("/settings/profile")}
        />
        {/* Google- or GitHub-only accounts have no password to change. */}
        {me.hasPassword ? (
          <Button
            label="Change password"
            icon="lock-outline"
            variant="outline"
            onPress={() => router.push("/settings/password")}
          />
        ) : null}
        <Button
          label="Sign out"
          icon="logout"
          variant="destructive"
          loading={isSigningOut}
          onPress={confirmSignOut}
        />
      </Card>
    </ScrollView>
  );
}
