import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Dumbbell, Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  component: ResetPasswordPage,
  head: () => ({
    meta: [{ title: "Choose a new password — RM Personal Training" }],
  }),
});

const fieldClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground/50 focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/25";

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setHasSession(!!data.session);
      setChecking(false);
    });

    // The recovery link opens a session with this event; keep listening in case
    // the URL is parsed a moment after mount.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        setHasSession(true);
        setChecking(false);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Use at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Both passwords need to match.");
      return;
    }

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    toast.success("Password updated — you're in.");
    navigate({ to: "/dashboard" });
  }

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
      </header>

      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-4">
        <div className="glass-strong p-5 sm:p-8">
          {checking ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-5 animate-spin" aria-label="Checking your reset link" />
            </div>
          ) : !hasSession ? (
            <div>
              <div className="flex size-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/10">
                <ShieldAlert className="size-5 text-amber-300" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-balance">
                This link has expired
              </h1>
              <p className="mt-2 text-sm text-pretty text-muted-foreground">
                Reset links are single use and last one hour. Request a fresh one and it'll work.
              </p>
              <Link
                to="/auth"
                search={{ mode: "forgot" }}
                className="btn-neon hover:btn-neon-hover mt-6 flex min-h-11 w-full items-center justify-center rounded-lg px-4 py-3 text-sm"
              >
                Send a new link
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <h1 className="font-display text-3xl font-bold text-balance">
                Choose a new password
              </h1>
              <p className="mt-2 text-sm text-pretty text-muted-foreground">
                You're signed in with your reset link. Pick something you'll remember.
              </p>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
                >
                  {error}
                </p>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      className={cn(fieldClass, "pr-12")}
                      type={reveal ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={password}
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
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Confirm password
                  </label>
                  <input
                    id="confirm-password"
                    className={fieldClass}
                    type={reveal ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Type it again"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
              </div>

              <ul className="mt-4 space-y-1.5">
                {[
                  { ok: password.length >= 6, label: "At least 6 characters" },
                  { ok: password.length > 0 && password === confirm, label: "Both entries match" },
                ].map((rule) => (
                  <li key={rule.label} className="flex items-center gap-2 text-xs">
                    <CheckCircle2
                      className={cn(
                        "size-3.5",
                        rule.ok ? "text-emerald-400" : "text-muted-foreground/50",
                      )}
                      aria-hidden="true"
                    />
                    <span className={rule.ok ? "text-foreground" : "text-muted-foreground"}>
                      {rule.label}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                type="submit"
                disabled={loading}
                className="btn-neon hover:btn-neon-hover mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm disabled:opacity-60"
              >
                {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Save password
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
