import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup", "forgot"]).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  component: AuthPage,
  head: () => ({
    meta: [
      { title: "Sign in — RM Personal Training" },
      { name: "description", content: "Access your RM Personal Training client hub." },
    ],
  }),
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<Mode>(search.mode ?? "signin");

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6 sm:py-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="btn-neon flex size-9 items-center justify-center rounded-lg">
            <Dumbbell className="size-5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold">
            RM<span className="text-gradient-neon">.</span>Training
          </span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back
        </Link>
      </header>

      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-4">
        <div className="glass-strong p-5 sm:p-8">
          <h1 className="font-display text-3xl font-bold text-balance">
            {mode === "signup" ? "Join the crew" : mode === "forgot" ? "Reset password" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            {mode === "signup"
              ? "Create an account in under a minute. RM reviews every signup and activates you by email."
              : mode === "forgot"
                ? "Enter the email you signed up with and we'll send a secure reset link."
                : "Sign in to book your next session."}
          </p>

          <div className="mt-6">
            {mode === "signup" ? (
              <SignUpForm />
            ) : mode === "forgot" ? (
              <ForgotForm onBack={() => setMode("signin")} />
            ) : (
              <SignInForm onForgot={() => setMode("forgot")} />
            )}
          </div>

          {mode !== "forgot" && (
            <div className="mt-6 border-t border-white/10 pt-4 text-center text-sm text-muted-foreground">
              {mode === "signup" ? (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    className="font-medium text-[color:var(--neon-cyan)] underline underline-offset-4"
                    onClick={() => setMode("signin")}
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  New here?{" "}
                  <button
                    type="button"
                    className="font-medium text-[color:var(--neon-cyan)] underline underline-offset-4"
                    onClick={() => setMode("signup")}
                  >
                    Create an account
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

const fieldClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/50 focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/25 disabled:opacity-60";

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-xs text-red-400 text-pretty">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function SubmitButton({
  loading,
  children,
  disabled,
}: {
  loading: boolean;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="btn-neon hover:btn-neon-hover mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm disabled:opacity-60"
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : children}
    </button>
  );
}

function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-pretty text-red-300"
    >
      {message}
    </p>
  );
}

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) return "That email and password don't match.";
  if (lower.includes("email not confirmed"))
    return "Confirm your email first — open the link we sent, then sign in.";
  if (lower.includes("user already registered"))
    return "That email already has an account. Sign in, or reset the password.";
  if (lower.includes("rate limit") || lower.includes("too many"))
    return "Too many attempts. Wait a minute and try again.";
  if (lower.includes("password should be")) return "Use at least 6 characters for the password.";
  return message;
}

/* ------------------------------- Sign in ------------------------------- */

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const next: typeof errors = {};
    if (!/.+@.+\..+/.test(email.trim())) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setLoading(false);
      setFormError(friendlyAuthError(error.message));
      return;
    }

    const uid = data.user?.id;
    let isAdmin = false;
    if (uid) {
      const { data: role } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", uid)
        .eq("role", "admin")
        .maybeSingle();
      isAdmin = !!role;
    }
    setLoading(false);
    toast.success("Signed in");
    navigate({ to: isAdmin ? "/admin" : "/dashboard" });
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError message={formError} />
      <Field label="Email" htmlFor="signin-email" error={errors.email}>
        <input
          id="signin-email"
          className={cn(fieldClass, errors.email && "border-red-500/60")}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "signin-email-error" : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>

      <Field label="Password" htmlFor="signin-password" error={errors.password}>
        <div className="relative">
          <input
            id="signin-password"
            className={cn(fieldClass, "pr-12", errors.password && "border-red-500/60")}
            type={reveal ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "signin-password-error" : undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onForgot}
          className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Forgot password?
        </button>
      </div>

      <SubmitButton loading={loading}>Sign in</SubmitButton>
    </form>
  );
}

/* -------------------------------- Sign up ------------------------------- */

const signupSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(80, "Keep the name under 80 characters."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Use at least 6 characters.").max(72, "Use 72 characters or fewer."),
  phone: z
    .string()
    .trim()
    .min(6, "Enter a contact number.")
    .max(20, "That number looks too long."),
  age: z
    .number({ invalid_type_error: "Enter your age." })
    .int("Enter a whole number.")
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

type SignupField = keyof z.infer<typeof signupSchema>;

function SignUpForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    age: "",
    height_cm: "",
    weight_kg: "",
  });
  const [reveal, setReveal] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<SignupField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [awaiting, setAwaiting] = useState<string | null>(null);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key as SignupField]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = signupSchema.safeParse({
      ...form,
      age: form.age === "" ? NaN : Number(form.age),
      height_cm: form.height_cm === "" ? NaN : Number(form.height_cm),
      weight_kg: form.weight_kg === "" ? NaN : Number(form.weight_kg),
    });

    if (!parsed.success) {
      const next: Partial<Record<SignupField, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as SignupField;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setLoading(true);
    const values = parsed.data;
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: {
          full_name: values.full_name,
          age: String(values.age),
          phone: values.phone,
          height_cm: String(values.height_cm),
          weight_kg: String(values.weight_kg),
        },
      },
    });
    setLoading(false);

    if (error) {
      setFormError(friendlyAuthError(error.message));
      return;
    }

    if (!data.session) {
      setAwaiting(values.email);
      return;
    }

    toast.success("Account created — RM will review it shortly.");
    navigate({ to: "/dashboard" });
  }

  if (awaiting) return <AwaitingConfirmation email={awaiting} />;

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError message={formError} />

      <Field label="Full name" htmlFor="signup-name" error={errors.full_name}>
        <input
          id="signup-name"
          className={cn(fieldClass, errors.full_name && "border-red-500/60")}
          autoComplete="name"
          placeholder="Ruwan Mendis"
          value={form.full_name}
          aria-invalid={!!errors.full_name}
          onChange={(e) => set("full_name", e.target.value)}
        />
      </Field>

      <Field label="Email" htmlFor="signup-email" error={errors.email}>
        <input
          id="signup-email"
          className={cn(fieldClass, errors.email && "border-red-500/60")}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          aria-invalid={!!errors.email}
          onChange={(e) => set("email", e.target.value)}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="signup-password"
        error={errors.password}
        hint="At least 6 characters."
      >
        <div className="relative">
          <input
            id="signup-password"
            className={cn(fieldClass, "pr-12", errors.password && "border-red-500/60")}
            type={reveal ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Choose a password"
            value={form.password}
            aria-invalid={!!errors.password}
            onChange={(e) => set("password", e.target.value)}
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>

      <Field label="Phone" htmlFor="signup-phone" error={errors.phone} hint="RM uses this if email fails.">
        <input
          id="signup-phone"
          className={cn(fieldClass, errors.phone && "border-red-500/60")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+94 77 123 4567"
          value={form.phone}
          aria-invalid={!!errors.phone}
          onChange={(e) => set("phone", e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-3 gap-2">
        <Field label="Age" htmlFor="signup-age" error={errors.age}>
          <input
            id="signup-age"
            className={cn(fieldClass, "px-2", errors.age && "border-red-500/60")}
            type="number"
            inputMode="numeric"
            min={10}
            max={100}
            placeholder="28"
            value={form.age}
            aria-invalid={!!errors.age}
            onChange={(e) => set("age", e.target.value)}
          />
        </Field>
        <Field label="Height" htmlFor="signup-height" error={errors.height_cm}>
          <input
            id="signup-height"
            className={cn(fieldClass, "px-2", errors.height_cm && "border-red-500/60")}
            type="number"
            inputMode="decimal"
            placeholder="cm"
            value={form.height_cm}
            aria-invalid={!!errors.height_cm}
            onChange={(e) => set("height_cm", e.target.value)}
          />
        </Field>
        <Field label="Weight" htmlFor="signup-weight" error={errors.weight_kg}>
          <input
            id="signup-weight"
            className={cn(fieldClass, "px-2", errors.weight_kg && "border-red-500/60")}
            type="number"
            inputMode="decimal"
            placeholder="kg"
            value={form.weight_kg}
            aria-invalid={!!errors.weight_kg}
            onChange={(e) => set("weight_kg", e.target.value)}
          />
        </Field>
      </div>

      <p className="text-xs text-pretty text-muted-foreground">
        You can add a profile photo and update these numbers any time from your profile.
      </p>

      <SubmitButton loading={loading}>Create account</SubmitButton>
    </form>
  );
}

function AwaitingConfirmation({ email }: { email: string }) {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function resend() {
    setLoading(true);
    const { error } = await supabase.auth.resend({ type: "signup", email });
    setLoading(false);
    if (error) {
      toast.error(friendlyAuthError(error.message));
      return;
    }
    setSent(true);
    toast.success("Verification email sent again");
  }

  return (
    <div className="rm-pop">
      <div className="btn-neon flex size-11 items-center justify-center rounded-xl">
        <Mail className="size-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-display text-2xl tracking-wide text-balance">Confirm your email</h2>
      <p className="mt-2 text-sm text-pretty text-muted-foreground">
        We sent a confirmation link to{" "}
        <span className="font-medium text-foreground">{email}</span>. Open it and you'll land back in
        the app.
      </p>
      <ul className="mt-4 space-y-2">
        {[
          "Open the email and tap the confirmation link",
          "You'll be returned to the app automatically",
          "Then sign in and wait for RM to activate you",
        ].map((step) => (
          <li key={step} className="flex items-start gap-2 text-sm">
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0 text-[color:var(--neon-cyan)]"
              aria-hidden="true"
            />
            <span className="text-pretty">{step}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-pretty text-muted-foreground">
        Nothing in your inbox? Check spam and promotions, then send it again below.
      </p>
      <button
        type="button"
        onClick={resend}
        disabled={loading || sent}
        className="glass mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm hover:bg-white/[0.08] disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Mail className="size-4" aria-hidden="true" />
        )}
        {sent ? "Sent — check again in a minute" : "Send the email again"}
      </button>
      <Link
        to="/auth"
        search={{ mode: "signin" }}
        className="mt-3 block text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Already confirmed? Sign in
      </Link>
    </div>
  );
}

/* ----------------------------- Forgot password --------------------------- */

function ForgotForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!/.+@.+\..+/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setError(undefined);
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (resetError) {
      setFormError(friendlyAuthError(resetError.message));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="rm-pop">
        <div className="btn-neon flex size-11 items-center justify-center rounded-xl">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-2xl tracking-wide text-balance">Check your inbox</h2>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          If <span className="font-medium text-foreground">{email}</span> has an account, a reset link
          is on its way. It expires in one hour.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="glass mt-6 flex min-h-11 w-full items-center justify-center rounded-lg px-4 py-3 text-sm hover:bg-white/[0.08]"
        >
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError message={formError} />
      <Field label="Email" htmlFor="forgot-email" error={error}>
        <input
          id="forgot-email"
          className={cn(fieldClass, error && "border-red-500/60")}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          aria-invalid={!!error}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <SubmitButton loading={loading}>Send reset link</SubmitButton>
      <button
        type="button"
        onClick={onBack}
        className="flex min-h-11 w-full items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to sign in
      </button>
    </form>
  );
}
