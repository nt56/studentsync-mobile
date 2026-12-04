import { FormError, FormNotice } from "@/components/auth/auth-shell";
import { CollegePicker } from "@/components/profile/college-picker";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { AppError } from "@/lib/errors";
import { LIMITS } from "@/lib/limits";
import { profileFormDefaults } from "@/lib/profile";
import { GENDERS, profileSchema, type ProfileForm } from "@/lib/validators";
import { useUpdateProfileMutation, type Me } from "@/store/api/profile-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { View } from "react-native";

/**
 * The profile fields, shared by complete-profile and settings/profile.
 * Saving calls update_my_profile, so both tables change together or not at all.
 */
export function ProfileFormView({
  me,
  mode,
}: {
  me: Me;
  /** `complete`: first save after Google/GitHub. `edit`: from settings, with bio and Discard. */
  mode: "complete" | "edit";
}) {
  const [save, { isLoading: saving }] = useUpdateProfileMutation();
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  // Bumped by Discard: remounts the fields so pickers drop what they show.
  const [version, setVersion] = useState(0);
  const editing = mode === "edit";

  const { control, handleSubmit, reset, formState } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: profileFormDefaults(me),
  });

  async function onSubmit(values: ProfileForm) {
    setFormError("");
    setSaved(false);
    try {
      await save(values).unwrap();
      // In `complete` mode the guards now move the app to the role's tabs.
      if (editing) {
        reset(values);
        setSaved(true);
      }
    } catch (err) {
      setFormError((err as AppError).message);
    }
  }

  function discard() {
    reset(profileFormDefaults(me));
    setVersion((v) => v + 1);
    setFormError("");
    setSaved(false);
  }

  return (
    <View className="gap-5">
      {/* While saving, nothing in the form can change. */}
      <View
        key={version}
        pointerEvents={saving ? "none" : "auto"}
        className={cn("gap-5", saving && "opacity-60")}
      >
        <View className="flex-row gap-3">
          <FormField
            control={control}
            name="firstName"
            label="First name"
            containerClassName="flex-1"
            autoComplete="given-name"
          />
          <FormField
            control={control}
            name="lastName"
            label="Last name"
            containerClassName="flex-1"
            autoComplete="family-name"
          />
        </View>

        {editing ? (
          <Input
            label="Email"
            value={me.email ?? ""}
            editable={false}
            hint="Your email can't be changed here."
          />
        ) : null}

        <Controller
          control={control}
          name="gender"
          render={({ field: { onChange, value }, fieldState: { error } }) => (
            <Select
              label="Gender"
              options={[...GENDERS]}
              value={value}
              onChange={onChange}
              error={error?.message}
              placeholder="Select your gender"
            />
          )}
        />

        <Controller
          control={control}
          name="dateOfBirth"
          render={({ field: { onChange, value }, fieldState: { error } }) => (
            <DateField
              label="Date of birth"
              value={value}
              onChange={onChange}
              error={error?.message}
              placeholder="You must be at least 16"
            />
          )}
        />

        <FormField
          control={control}
          name="phone"
          label="Phone"
          placeholder="+91 98765 43210"
          keyboardType="phone-pad"
          autoComplete="tel"
          hint="10-15 digits. Spaces, dashes and a country code are fine."
        />

        <Controller
          control={control}
          name="collegeId"
          render={({ field: { onChange, value }, fieldState: { error } }) => (
            <CollegePicker
              value={value}
              initialName={me.college?.name}
              onChange={(id) => onChange(id)}
              error={error?.message}
            />
          )}
        />

        {editing ? (
          <FormField
            control={control}
            name="bio"
            label="Bio"
            placeholder="A line or two about you"
            multiline
            maxLength={LIMITS.BIO}
            numberOfLines={4}
            textAlignVertical="top"
            hint={`Optional, up to ${LIMITS.BIO} characters.`}
          />
        ) : null}
      </View>

      {saved ? <FormNotice message="Profile saved." /> : null}
      <FormError message={formError} />

      {editing ? (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Button
              label="Discard"
              variant="outline"
              size="lg"
              disabled={saving || !formState.isDirty}
              onPress={discard}
            />
          </View>
          <View className="flex-[2]">
            <Button
              label="Save"
              size="lg"
              loading={saving}
              disabled={!formState.isDirty}
              onPress={handleSubmit(onSubmit)}
            />
          </View>
        </View>
      ) : (
        <Button
          label="Save and continue"
          size="lg"
          loading={saving}
          onPress={handleSubmit(onSubmit)}
        />
      )}
    </View>
  );
}
