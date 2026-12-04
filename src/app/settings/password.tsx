import { AuthShell, FormError, FormNotice } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AppError } from "@/lib/errors";
import { changePasswordSchema, type ChangePasswordForm } from "@/lib/validators";
import { useChangePasswordMutation } from "@/store/api/auth-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

export default function ChangePassword() {
  const [change, { isLoading }] = useChangePasswordMutation();
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState("");

  const { control, handleSubmit, reset } = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit({ currentPassword, newPassword }: ChangePasswordForm) {
    setFormError("");
    setDone("");
    try {
      const { othersSignedOut } = await change({ currentPassword, newPassword }).unwrap();
      reset();
      setDone(
        othersSignedOut
          ? "Password changed. Your other devices were signed out."
          : "Password changed, but your other devices couldn't be signed out. Check your connection and sign out on them.",
      );
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  return (
    <AuthShell title="Change password" subtitle="Your other devices will be signed out">
      {done ? <FormNotice message={done} /> : null}
      <FormField
        control={control}
        name="currentPassword"
        label="Current password"
        password
        autoCapitalize="none"
        autoComplete="current-password"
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
      <Button label="Change password" onPress={handleSubmit(onSubmit)} loading={isLoading} size="lg" />
    </AuthShell>
  );
}
