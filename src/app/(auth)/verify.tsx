import { AuthShell, FormError, FormNotice } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AppError } from "@/lib/errors";
import { codeSchema, type CodeForm } from "@/lib/validators";
import {
  useResendSignUpCodeMutation,
  useVerifySignUpMutation,
} from "@/store/api/auth-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

const RESEND_SECONDS = 60;

export default function Verify() {
  const router = useRouter();
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [verify, { isLoading }] = useVerifySignUpMutation();
  const [resend, { isLoading: isResending }] = useResendSignUpCodeMutation();
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  // A code was just sent (sign-up or sign-in), so the first resend waits too.
  const [wait, setWait] = useState(RESEND_SECONDS);

  const { control, handleSubmit } = useForm<CodeForm>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: "" },
  });

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function onSubmit({ code }: CodeForm) {
    setFormError("");
    try {
      // Success signs the person in; the guards move the app to their tabs.
      await verify({ email, code }).unwrap();
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  async function onResend() {
    setFormError("");
    setNotice("");
    try {
      await resend({ email }).unwrap();
      setNotice("We sent a new code.");
      setWait(RESEND_SECONDS);
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  // Opened without an email (an old link): nothing to confirm.
  if (!email) return <Redirect href="/sign-in" />;

  return (
    <AuthShell
      title="Check your email"
      subtitle={`Enter the 6-digit code we sent to ${email}`}
    >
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
      {notice ? <FormNotice message={notice} /> : null}
      <FormError message={formError} />
      <Button label="Confirm" onPress={handleSubmit(onSubmit)} loading={isLoading} size="lg" />
      <Button
        label={wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
        variant="ghost"
        disabled={wait > 0}
        loading={isResending}
        onPress={onResend}
      />
      <Button label="Back to sign in" variant="ghost" onPress={() => router.replace("/sign-in")} />
    </AuthShell>
  );
}
