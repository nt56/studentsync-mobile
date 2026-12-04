import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { useMe } from "@/hooks/use-auth";
import { useAppSelector } from "@/store/hooks";
import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Unknown or guarded route (a deep link into a screen this role can't open). */
export default function NotFound() {
  const router = useRouter();
  const status = useAppSelector((s) => s.auth.status);
  const { data: me } = useMe();

  const home: Href =
    status !== "signedIn"
      ? "/"
      : me?.role === "organizer"
        ? "/organize/dashboard"
        : me?.role === "admin"
          ? "/admin/dashboard"
          : "/home";

  return (
    <SafeAreaView className="flex-1 bg-background">
      <EmptyState
        icon="map-marker-question-outline"
        title="Page not found"
        subtitle="That link doesn't lead anywhere you can open."
      />
      <View className="px-6 pb-6">
        <Button label="Go home" onPress={() => router.replace(home)} />
      </View>
    </SafeAreaView>
  );
}
