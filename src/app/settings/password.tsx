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
  const [done, setDone] = useState(false);

  const { control, handleSubmit, reset } = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit({ currentPassword, newPassword }: ChangePasswordForm) {
    setFormError("");
    setDone(false);
    try {
      await change({ currentPassword, newPassword }).unwrap();
      reset();
      setDone(true);
    } catch (err) {
      const error = err as AppError;
      setFormError(
        error.code === "reauthentication_needed" || error.code === "current_password_mismatch"
          ? "Your current password is wrong."
          : error.message,
      );
    }
  }

  return (
    <AuthShell title="Change password" subtitle="Your other devices will be signed out">
      {done ? <FormNotice message="Password changed. Your other devices were signed out." /> : null}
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
