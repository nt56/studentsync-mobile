import { AvatarPicker } from "@/components/profile/avatar-picker";
import { ProfileFormView } from "@/components/profile/profile-form";
import { Card } from "@/components/ui/card";
import { ErrorState, Spinner } from "@/components/ui/states";
import { useMe } from "@/hooks/use-auth";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";

export default function EditProfile() {
  const { data: me, isLoading, refetch } = useMe();

  if (isLoading) return <Spinner />;
  if (!me) return <ErrorState message="Couldn't load your profile." onRetry={refetch} />;

  return (
    // `behavior="height"` resizes the screen above the keyboard on Android.
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-10"
        keyboardShouldPersistTaps="handled"
      >
        <Card className="items-center p-6">
          <AvatarPicker me={me} />
        </Card>
        <Card className="p-4">
          <ProfileFormView me={me} mode="edit" />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
