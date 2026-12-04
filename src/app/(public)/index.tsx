import { FormNotice } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/store/hooks";
import { useRouter } from "expo-router";
import { Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** The welcome screen: the first thing a signed-out person sees. */
export default function Welcome() {
  const router = useRouter();
  // Set when the app signed someone out, e.g. "This account is no longer available."
  const notice = useAppSelector((s) => s.auth.notice);
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <Image
          source={require("../../../assets/images/StudentSync_icon.png")}
          style={{ width: 140, height: 140 }}
          resizeMode="contain"
        />
        <Text className="text-4xl font-bold text-foreground">StudentSync</Text>
        <Text className="text-center text-base text-muted-foreground">
          Discover, join and run campus events, all in one place.
        </Text>
      </View>
      <View className="gap-3 px-6 pb-6">
        {notice ? <FormNotice message={notice} /> : null}
        <Button label="Create account" size="lg" onPress={() => router.push("/sign-up")} />
        <Button label="Sign in" size="lg" variant="outline" onPress={() => router.push("/sign-in")} />
        <SocialButtons />
        <Button label="Browse events" variant="ghost" onPress={() => router.push("/browse")} />
      </View>
    </SafeAreaView>
  );
}
