import { AuthShell, FormError } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AppError } from "@/lib/errors";
import { forgotPasswordSchema, type ForgotPasswordForm } from "@/lib/validators";
import { useRequestPasswordResetMutation } from "@/store/api/auth-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Text } from "react-native";

export default function ForgotPassword() {
  const router = useRouter();
  const [request, { isLoading }] = useRequestPasswordResetMutation();
  const [formError, setFormError] = useState("");

  const { control, handleSubmit } = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit({ email }: ForgotPasswordForm) {
    setFormError("");
    try {
      // The answer is the same whether or not an account exists, so nobody can
      // use this screen to find out who has one.
      await request({ email }).unwrap();
      router.push({ pathname: "/reset-password", params: { email, sent: "1" } });
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  return (
    <AuthShell
      title="Forgot password?"
      subtitle="Enter your email and we'll send you a code"
      footer={
        <Link href="/sign-in" asChild>
          <Text className="text-sm font-semibold text-primary">Back to sign in</Text>
        </Link>
      }
    >
      <FormField
        control={control}
        name="email"
        label="Email"
        placeholder="you@college.edu"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
      />
      <FormError message={formError} />
      <Button label="Send code" onPress={handleSubmit(onSubmit)} loading={isLoading} size="lg" />
    </AuthShell>
  );
}
