import { ComingSoon } from "@/components/ui/coming-soon";
import { useMe } from "@/hooks/use-auth";
import { Text, View } from "react-native";

export default function Home() {
  const { data: me } = useMe();
  return (
    <View className="flex-1 bg-background">
      <Text className="px-4 pt-4 text-2xl font-bold text-foreground">
        Hi{me ? `, ${me.firstName}` : ""}
      </Text>
      <ComingSoon
        icon="home-outline"
        title="Your home feed"
        phase={2}
        description="Upcoming events and recommendations will show here."
      />
    </View>
  );
}
