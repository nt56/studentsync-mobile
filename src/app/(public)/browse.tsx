import { ComingSoon } from "@/components/ui/coming-soon";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Browse() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <ComingSoon
        icon="calendar-search"
        title="Browse events"
        phase={2}
        description="Public events will be listed here, even before you sign in."
      />
    </SafeAreaView>
  );
}
