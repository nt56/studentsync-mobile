import { AuthShell, FormError, FormNotice } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AppError } from "@/lib/errors";
import { signInSchema, type SignInForm } from "@/lib/validators";
import {
  useResendSignUpCodeMutation,
  useSignInMutation,
} from "@/store/api/auth-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { noticeSet } from "@/store/slices/auth-slice";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Text } from "react-native";

export default function SignIn() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const notice = useAppSelector((s) => s.auth.notice);
  const [signIn, { isLoading }] = useSignInMutation();
  const [resend] = useResendSignUpCodeMutation();
  const [formError, setFormError] = useState("");

  const { control, handleSubmit } = useForm<SignInForm>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: SignInForm) {
    setFormError("");
    dispatch(noticeSet(null));
    try {
      // Success needs no navigation: the auth listener flips the guards.
      await signIn(values).unwrap();
    } catch (err) {
      const error = err as AppError;
      if (error.code === "email_not_confirmed") {
        await resend({ email: values.email }).unwrap().catch(() => {});
        router.push({ pathname: "/verify", params: { email: values.email } });
        return;
      }
      setFormError(error.message);
    }
  }

  return (
    <AuthShell
      title="Welcome back!"
      subtitle="Sign in to your StudentSync account"
      footer={
        <Text className="text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href="/sign-up" asChild>
            <Text className="font-semibold text-primary">Sign up</Text>
          </Link>
        </Text>
      }
    >
      {notice ? <FormNotice message={notice} /> : null}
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
      <FormField
        control={control}
        name="password"
        label="Password"
        placeholder="Your password"
        password
        autoCapitalize="none"
        autoComplete="current-password"
      />
      <Link href="/forgot-password" asChild>
        <Text className="self-end text-sm font-medium text-primary">
          Forgot password?
        </Text>
      </Link>
      <FormError message={formError} />
      <Button
        label="Sign in"
        onPress={handleSubmit(onSubmit)}
        loading={isLoading}
        size="lg"
      />
      <SocialButtons />
    </AuthShell>
  );
}
