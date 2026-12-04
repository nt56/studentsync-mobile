import { AuthShell, FormError, FormNotice } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AppError } from "@/lib/errors";
import { resetPasswordSchema, type ResetPasswordForm } from "@/lib/validators";
import { useResetPasswordMutation, useSignOutMutation } from "@/store/api/auth-api";
import type { RootState } from "@/store";
import { useAppDispatch } from "@/store/hooks";
import { recoveryFinished } from "@/store/slices/auth-slice";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useStore } from "react-redux";
import { Text } from "react-native";

export default function ResetPassword() {
  const { email = "", sent } = useLocalSearchParams<{ email?: string; sent?: string }>();
  const [reset, { isLoading }] = useResetPasswordMutation();
  const [formError, setFormError] = useState("");
  const store = useStore<RootState>();
  const dispatch = useAppDispatch();
  const [endSession] = useSignOutMutation();

  // A failed try keeps the recovery session so a retry needs no new code.
  // Leaving the screen without a new password ends that session.
  useEffect(
    () => () => {
      if (!store.getState().auth.recovering) return;
      // Sign out first: clearing `recovering` first would flash the app's tabs.
      void endSession().finally(() => dispatch(recoveryFinished()));
    },
    [store, dispatch, endSession],
  );

  const { control, handleSubmit } = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { code: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit({ code, newPassword }: ResetPasswordForm) {
    setFormError("");
    try {
      // Success signs the person in with the new password.
      await reset({ email, code, newPassword }).unwrap();
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter the code from your email and choose a new password"
      footer={
        <Link href="/forgot-password" asChild>
          <Text className="text-sm font-semibold text-primary">Send a new code</Text>
        </Link>
      }
    >
      {sent ? <FormNotice message="If an account exists for that email, we sent a code." /> : null}
      <FormField
        control={control}
        name="code"
        label="Code"
        placeholder="123456"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
      />
      <FormField
        control={control}
        name="newPassword"
        label="New password"
        password
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <FormField
        control={control}
        name="confirmPassword"
        label="Confirm new password"
        password
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <FormError message={formError} />
      <Button label="Reset password" onPress={handleSubmit(onSubmit)} loading={isLoading} size="lg" />
    </AuthShell>
  );
}
