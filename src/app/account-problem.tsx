import { Button } from "@/components/ui/button";
import { ErrorState, Spinner } from "@/components/ui/states";
import { useMe, useSignOut } from "@/hooks/use-auth";
import { useAppDispatch } from "@/store/hooks";
import { noticeSet } from "@/store/slices/auth-slice";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const REMOVED = "This account is no longer available.";

/** Shown instead of the app when the signed-in profile can't be used. */
export default function AccountProblem() {
  const dispatch = useAppDispatch();
  const { data: me, isLoading, isFetching, isUninitialized, refetch } = useMe();
  const { signOut, isSigningOut } = useSignOut();

  // A profile that is gone (or flagged deleted) cannot recover: sign out and
  // say why on the sign-in screen.
  const removed = !isLoading && !isUninitialized && !isFetching && (me === null || me?.deleted === true);
  useEffect(() => {
    if (!removed) return;
    dispatch(noticeSet(REMOVED));
    void signOut();
  }, [removed, dispatch, signOut]);

  if (removed) return <Spinner />;
  return (
    <SafeAreaView className="flex-1 bg-background">
      <ErrorState
        title="Couldn't load your account"
        message="Check your connection and try again."
        onRetry={() => void refetch()}
      />
      <View className="px-6 pb-6">
        <Button label="Sign out" variant="outline" loading={isSigningOut} onPress={() => void signOut()} />
      </View>
    </SafeAreaView>
  );
}
