import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Save,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Avatar } from "@/components/Avatar";
import { calcBMI, bmiCategory } from "@/lib/health-utils";
import { forgetAvatar } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
  head: () => ({ meta: [{ title: "Your profile — RM Personal Training" }] }),
});

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your name.").max(80, "Keep it under 80 characters."),
  phone: z
    .string()
    .trim()
    .max(20, "That number looks too long.")
    .refine((value) => value === "" || value.length >= 6, "Enter a contact number."),
  age: z
    .number({ invalid_type_error: "Enter your age." })
    .int("Use a whole number.")
    .min(10, "Age must be 10–100.")
    .max(100, "Age must be 10–100."),
  height_cm: z
    .number({ invalid_type_error: "Enter your height." })
    .min(80, "Height must be 80–260 cm.")
    .max(260, "Height must be 80–260 cm."),
  weight_kg: z
    .number({ invalid_type_error: "Enter your weight." })
    .min(25, "Weight must be 25–300 kg.")
    .max(300, "Weight must be 25–300 kg."),
});

type FormKey = "full_name" | "phone" | "age" | "height_cm" | "weight_kg";

const fieldClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground/50 focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/25";

function ProfilePage() {
  const { user, isAdmin } = Route.useRouteContext();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    age: "",
    height_cm: "",
    weight_kg: "",
  });
  const [initial, setInitial] = useState(form);
  const [errors, setErrors] = useState<Partial<Record<FormKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name,phone,age,height_cm,weight_kg,avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (error) toast.error(error.message);
      const next = {
        full_name: data?.full_name ?? "",
        phone: data?.phone ?? "",
        age: data?.age != null ? String(data.age) : "",
        height_cm: data?.height_cm != null ? String(data.height_cm) : "",
        weight_kg: data?.weight_kg != null ? String(data.weight_kg) : "",
      };
      setForm(next);
      setInitial(next);
      setAvatarPath(data?.avatar_url ?? null);
      setLoading(false);
    })();
  }, [user.id]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const height = form.height_cm === "" ? null : Number(form.height_cm);
  const weight = form.weight_kg === "" ? null : Number(form.weight_kg);
  const bmi = calcBMI(height, weight);
  const category = bmiCategory(bmi);

  function set(key: FormKey, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = schema.safeParse({
      ...form,
      age: form.age === "" ? NaN : Number(form.age),
      height_cm: form.height_cm === "" ? NaN : Number(form.height_cm),
      weight_kg: form.weight_kg === "" ? NaN : Number(form.weight_kg),
    });

    if (!parsed.success) {
      const next: Partial<Record<FormKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FormKey;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.full_name,
        phone: parsed.data.phone || null,
        age: parsed.data.age,
        height_cm: parsed.data.height_cm,
        weight_kg: parsed.data.weight_kg,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
    setSaving(false);

    if (error) {
      setFormError(error.message);
      return;
    }
    setInitial(form);
    toast.success("Profile saved");
  }

  async function uploadAvatar(file: File) {
    setFormError(null);
    if (!file.type.startsWith("image/")) {
      setFormError("Pick an image file (JPG, PNG or WebP).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setFormError("That image is over 5 MB. Use a smaller one.");
      return;
    }

    setUploading(true);
    const extension = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const path = `${user.id}/avatar-${Date.now()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      setUploading(false);
      setFormError(uploadError.message);
      return;
    }

    const previous = avatarPath;
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: path, updated_at: new Date().toISOString() })
      .eq("id", user.id);

    setUploading(false);
    if (updateError) {
      setFormError(updateError.message);
      return;
    }

    forgetAvatar(previous);
    setAvatarPath(path);
    toast.success("Photo updated");
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/auth";
  }

  if (loading) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-36 rounded-lg" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pt-4">
      <div className="flex items-center gap-2">
        <Link
          to={isAdmin ? "/admin" : "/dashboard"}
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/5 hover:text-foreground"
          aria-label="Back"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Account</p>
          <h1 className="font-display text-2xl font-bold">Your profile</h1>
        </div>
      </div>

      {/* Photo + identity */}
      <div className="glass-strong flex items-center gap-4 p-4">
        <div className="relative shrink-0">
          <Avatar url={avatarPath} name={form.full_name || "Athlete"} size={68} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            aria-label="Change profile photo"
            className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border border-white/20 bg-card text-foreground shadow-lg hover:bg-white/10 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="size-3.5" aria-hidden="true" />
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadAvatar(file);
              event.target.value = "";
            }}
          />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-semibold">
            {form.full_name || "Your name"}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <Mail className="size-3.5 shrink-0" aria-hidden="true" />
            {user.email}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Tap the camera to change your photo (max 5 MB).
          </p>
        </div>
      </div>

      {/* Body metrics */}
      <form onSubmit={save} className="glass-strong space-y-4 p-4 sm:p-5" noValidate>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Your body</h2>
          <span
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide",
              category.cls,
            )}
          >
            BMI {bmi ?? "–"} · {category.label}
          </span>
        </div>

        {formError && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-pretty text-red-300"
          >
            {formError}
          </p>
        )}

        <div>
          <label
            htmlFor="profile-name"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Full name
          </label>
          <input
            id="profile-name"
            className={cn(fieldClass, errors.full_name && "border-red-500/60")}
            value={form.full_name}
            autoComplete="name"
            aria-invalid={!!errors.full_name}
            onChange={(event) => set("full_name", event.target.value)}
          />
          {errors.full_name && (
            <p role="alert" className="mt-1 text-xs text-red-400">
              {errors.full_name}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="profile-phone"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Phone
          </label>
          <input
            id="profile-phone"
            className={cn(fieldClass, errors.phone && "border-red-500/60")}
            value={form.phone}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+94 77 123 4567"
            aria-invalid={!!errors.phone}
            onChange={(event) => set("phone", event.target.value)}
          />
          {errors.phone && (
            <p role="alert" className="mt-1 text-xs text-red-400">
              {errors.phone}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <MetricInput
            id="profile-age"
            label="Age"
            value={form.age}
            error={errors.age}
            onChange={(v) => set("age", v)}
          />
          <MetricInput
            id="profile-height"
            label="Height cm"
            value={form.height_cm}
            error={errors.height_cm}
            onChange={(v) => set("height_cm", v)}
          />
          <MetricInput
            id="profile-weight"
            label="Weight kg"
            value={form.weight_kg}
            error={errors.weight_kg}
            onChange={(v) => set("weight_kg", v)}
          />
        </div>

        <p className="text-xs text-pretty text-muted-foreground">
          Keep these current — RM programs your sessions around them, and the BMI card on your home
          screen updates with them.
        </p>

        <button
          type="submit"
          disabled={saving || !dirty}
          className="btn-neon hover:btn-neon-hover flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {dirty ? "Save changes" : "Everything saved"}
          {!dirty && !saving && (
            <CheckCircle2 className="size-4 text-emerald-400" aria-hidden="true" />
          )}
        </button>
      </form>

      {/* Account actions */}
      <div className="glass divide-y divide-white/10 overflow-hidden">
        <Link
          to="/auth"
          search={{ mode: "forgot" }}
          className="flex min-h-12 items-center gap-3 px-4 py-3 text-sm hover:bg-white/[0.06]"
        >
          <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">Change password</span>
          <span className="text-xs text-muted-foreground">Email link</span>
        </Link>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-white/[0.06]"
        >
          <LogOut className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">Sign out</span>
        </button>
      </div>
    </div>
  );
}

function MetricInput({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </label>
      <input
        id={id}
        className={cn(fieldClass, "px-2", error && "border-red-500/60")}
        type="number"
        inputMode="decimal"
        value={value}
        aria-invalid={!!error}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <p role="alert" className="mt-1 text-[11px] text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
