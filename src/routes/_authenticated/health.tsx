import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { CheckCircle2, HeartPulse, Loader2, Save, ShieldPlus } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  GuideButton,
  SpotlightTour,
  useFirstVisitGuide,
  type GuideStep,
} from "@/components/SpotlightTour";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/health")({
  component: HealthPage,
});

const HEALTH_GUIDE: GuideStep[] = [
  {
    target: "health-injuries",
    title: "Injuries live here",
    body: "Aches, past surgeries, mobility limits. The more specific it is, the safer the session.",
  },
  {
    target: "health-allergies",
    title: "And allergies here",
    body: "Foods, medications, anything environmental RM should plan around.",
  },
  {
    target: "health-save",
    title: "Save when you're done",
    body: "It updates RM's view immediately. Nothing is sent until you tap Save.",
  },
];

const schema = z.object({
  injuries: z.string().trim().max(1000, "Keep it under 1000 characters."),
  allergies: z.string().trim().max(1000, "Keep it under 1000 characters."),
  notes: z.string().trim().max(1000, "Keep it under 1000 characters."),
});

const EMPTY = { injuries: "", allergies: "", notes: "" };

function HealthPage() {
  const { user } = Route.useRouteContext();
  const [form, setForm] = useState(EMPTY);
  const [initial, setInitial] = useState(EMPTY);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guide = useFirstVisitGuide("rm.guide.health.v1");

  useEffect(() => {
    (async () => {
      const { data, error: loadError } = await supabase
        .from("health_profiles")
        .select("injuries,allergies,notes,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (loadError) toast.error(loadError.message);
      if (data) {
        const next = {
          injuries: data.injuries ?? "",
          allergies: data.allergies ?? "",
          notes: data.notes ?? "",
        };
        setForm(next);
        setInitial(next);
        setUpdatedAt(data.updated_at ?? null);
      }
      setLoading(false);
    })();
  }, [user.id]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setError(null);
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the fields and try again.");
      return;
    }

    setSaving(true);
    const now = new Date().toISOString();
    const { error: saveError } = await supabase
      .from("health_profiles")
      .upsert({ user_id: user.id, ...parsed.data, updated_at: now });
    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }
    setInitial(form);
    setUpdatedAt(now);
    toast.success("Health profile saved");
  }

  if (loading) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-40 rounded-lg" />
        <Skeleton className="h-40 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Your body</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-balance">Health profile</h1>
          <p className="mt-2 max-w-md text-sm text-pretty text-muted-foreground">
            Keep these current so every session is safe and pushes you the right way.
          </p>
        </div>
        <GuideButton onClick={() => guide.setOpen(true)} />
      </div>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {dirty ? (
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="size-1.5 rounded-full bg-amber-400" aria-hidden="true" />
            Unsaved changes
          </span>
        ) : updatedAt ? (
          <>
            <CheckCircle2 className="size-3.5 text-emerald-400" aria-hidden="true" />
            Last updated{" "}
            {new Date(updatedAt).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </>
        ) : (
          "Not filled in yet — RM will use this to plan your sessions."
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-pretty text-red-300">
          {error}
        </p>
      )}

      <GlassField
        tourId="health-injuries"
        id="health-injuries-input"
        icon={<HeartPulse className="size-5 text-[color:var(--neon-magenta)]" aria-hidden="true" />}
        title="Current injuries"
        hint="Aches, past surgeries, mobility limits."
        value={form.injuries}
        onChange={(value) => setForm({ ...form, injuries: value })}
      />
      <GlassField
        tourId="health-allergies"
        id="health-allergies-input"
        icon={<ShieldPlus className="size-5 text-[color:var(--neon-cyan)]" aria-hidden="true" />}
        title="Allergies"
        hint="Foods, medications, environmental triggers."
        value={form.allergies}
        onChange={(value) => setForm({ ...form, allergies: value })}
      />
      <GlassField
        id="health-notes-input"
        icon={<HeartPulse className="size-5 text-[color:var(--neon-cyan)]" aria-hidden="true" />}
        title="Notes for RM"
        hint="Anything else the trainer should know."
        value={form.notes}
        onChange={(value) => setForm({ ...form, notes: value })}
      />

      <button
        type="button"
        onClick={save}
        disabled={saving || !dirty}
        data-tour="health-save"
        className="btn-neon hover:btn-neon-hover flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="size-4" aria-hidden="true" />
        )}
        {dirty ? "Save profile" : "Profile saved"}
      </button>

      <SpotlightTour
        steps={HEALTH_GUIDE}
        open={guide.open}
        onOpenChange={guide.setOpen}
        onComplete={guide.markSeen}
      />
    </div>
  );
}

function GlassField({
  icon,
  title,
  hint,
  value,
  onChange,
  tourId,
  id,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  tourId?: string;
  id: string;
}) {
  return (
    <div className="glass-strong p-4 sm:p-5" data-tour={tourId}>
      <div className="flex items-center gap-2">
        {icon}
        <label htmlFor={id} className="font-display text-lg font-semibold">
          {title}
        </label>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        maxLength={1000}
        className="mt-3 w-full resize-none rounded-lg border border-white/12 bg-black/30 p-3 text-sm outline-none transition focus:border-[color:var(--neon-cyan)] focus:ring-2 focus:ring-[color:var(--neon-cyan)]/25"
        placeholder="Type here…"
      />
      <div className="mt-1 text-right text-[10px] tabular-nums text-muted-foreground">
        {value.length}/1000
      </div>
    </div>
  );
}
