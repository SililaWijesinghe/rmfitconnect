import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Clock,
  HeartPulse,
  HelpCircle,
  UserPen,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Avatar } from "@/components/Avatar";
import {
  GuideButton,
  SpotlightTour,
  useFirstVisitGuide,
  type GuideStep,
} from "@/components/SpotlightTour";
import { calcBMI, bmiCategory } from "@/lib/health-utils";
import { formatLongDateKey, hoursUntil, isSlotPast, todayKey } from "@/lib/dates";
import { endTimeOf } from "@/lib/slots";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Profile = {
  full_name: string;
  status: "pending" | "active" | "denied";
  avatar_url: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  age: number | null;
};

type Upcoming = { id: string; slot_date: string; slot_start: string; period: string };

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

const DASHBOARD_GUIDE: GuideStep[] = [
  {
    target: "dashboard-status",
    title: "Your status badge",
    body: "Pending until RM approves you, then Active. Booking stays locked until it says Active.",
  },
  {
    target: "dashboard-next",
    title: "Your next session",
    body: "The nearest booking sits right here, with a countdown so you never lose track.",
  },
  {
    target: "dashboard-metrics",
    title: "Your body numbers",
    body: "Age, height and weight feed the BMI card. Update them any time from your profile.",
  },
  {
    target: "nav-book",
    title: "Tap Book to reserve a session",
    body: "Fourteen days of one-hour slots. Morning takes 2 clients, evening takes 4.",
  },
  {
    target: "nav-health",
    title: "Tell RM about your body",
    body: "Injuries and allergies are programmed around, so keep this one current.",
  },
];

function Dashboard() {
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);
  const [loading, setLoading] = useState(true);
  const guide = useFirstVisitGuide("rm.guide.dashboard.v1");

  useEffect(() => {
    (async () => {
      const [{ data: profileRow }, { data: bookingRows }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name,status,avatar_url,height_cm,weight_kg,age")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("bookings")
          .select("id,slot_date,slot_start,period")
          .eq("user_id", user.id)
          .gte("slot_date", todayKey())
          .order("slot_date", { ascending: true })
          .order("slot_start", { ascending: true })
          .limit(5),
      ]);
      setProfile((profileRow as Profile | null) ?? null);
      setUpcoming(
        ((bookingRows as Upcoming[] | null) ?? []).filter(
          (row) => !isSlotPast(row.slot_date, row.slot_start.slice(0, 5)),
        ),
      );
      setLoading(false);
    })();
  }, [user.id]);

  if (loading) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-40 rounded-lg" />
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
        <Skeleton className="h-24 rounded-lg" />
        <Skeleton className="h-28 rounded-lg" />
      </div>
    );
  }

  const status = profile?.status ?? "pending";
  const bmi = calcBMI(profile?.height_cm ?? null, profile?.weight_kg ?? null);
  const category = bmiCategory(bmi);
  const next = upcoming[0];
  const firstName = profile?.full_name?.split(" ")[0];

  return (
    <div className="space-y-5 pt-4">
      <div className="glass-strong overflow-hidden p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <Avatar url={profile?.avatar_url} name={profile?.full_name ?? "A"} size={60} />
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Welcome back</p>
            <h1 className="mt-1 truncate font-display text-2xl font-bold sm:text-3xl">
              {firstName || "Athlete"}
            </h1>
          </div>
          <Link
            to="/profile"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <UserPen className="size-3.5" aria-hidden="true" />
            Edit
          </Link>
        </div>
        <div
          data-tour="dashboard-status"
          className="mt-4 flex flex-wrap items-center gap-2 rounded-lg text-sm"
        >
          <StatusBadge status={status} />
          <GuideButton tourId="dashboard-guide" onClick={() => guide.setOpen(true)} />
        </div>
      </div>

      {/* Next session — the answer to "when do I train next?" */}
      <section data-tour="dashboard-next" aria-label="Next session">
        {next ? (
          <div className="glass-strong overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                Next session
              </p>
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--neon-cyan)]">
                {countdown(next.slot_date, next.slot_start)}
              </span>
            </div>
            <div className="p-5">
              <p className="font-display text-2xl leading-tight text-balance sm:text-3xl">
                {formatLongDateKey(next.slot_date)}
              </p>
              <p className="rm-tabular mt-1 font-display text-xl text-muted-foreground">
                {next.slot_start.slice(0, 5)} – {endTimeOf(next.slot_start)}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to="/my-bookings"
                  className="btn-neon hover:btn-neon-hover inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs"
                >
                  View details
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/book"
                  className="glass inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs hover:bg-white/[0.08]"
                >
                  <CalendarPlus className="size-3.5" aria-hidden="true" />
                  Book another
                </Link>
              </div>
              {upcoming.length > 1 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  +{upcoming.length - 1} more upcoming{" "}
                  {upcoming.length - 1 === 1 ? "session" : "sessions"}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="glass p-5 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-white/15 bg-white/5">
              <Clock className="size-5 text-[color:var(--neon-cyan)]" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-lg font-semibold">No session booked yet</p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-pretty text-muted-foreground">
              Slots are limited to 2 clients in the morning and 4 in the evening. Grab yours before
              they fill.
            </p>
            <Link
              to="/book"
              className="btn-neon hover:btn-neon-hover mt-4 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs"
            >
              <CalendarPlus className="size-4" aria-hidden="true" />
              Book your first session
            </Link>
          </div>
        )}
      </section>

      <div data-tour="dashboard-metrics" className="grid grid-cols-3 gap-3">
        <Metric label="Age" value={profile?.age ?? "–"} />
        <Metric
          label="Height"
          value={profile?.height_cm ? `${profile.height_cm}` : "–"}
          unit="cm"
        />
        <Metric
          label="Weight"
          value={profile?.weight_kg ? `${profile.weight_kg}` : "–"}
          unit="kg"
        />
      </div>

      <div
        className={cn(
          "glass border p-5",
          category.cls
            .split(" ")
            .filter((c) => c.startsWith("border-"))
            .join(" "),
        )}
      >
        <div className="flex items-center gap-3">
          <Activity
            className={cn(
              "size-6 shrink-0",
              category.cls
                .split(" ")
                .filter((c) => c.startsWith("text-"))
                .join(" "),
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Your BMI</p>
            <div className="flex items-end gap-2">
              <span className="font-display text-4xl font-bold tabular-nums">{bmi ?? "–"}</span>
              <span
                className={cn(
                  "mb-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                  category.cls,
                )}
              >
                {category.label}
              </span>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-pretty text-muted-foreground">
          {bmi === null ? (
            <Link
              to="/profile"
              className="text-[color:var(--neon-cyan)] underline underline-offset-4"
            >
              Add your height and weight
            </Link>
          ) : (
            <>
              Healthy range is 18.5 – 24.9.{" "}
              <Link
                to="/profile"
                className="text-[color:var(--neon-cyan)] underline underline-offset-4"
              >
                Update weight
              </Link>
            </>
          )}
        </p>
      </div>

      {status === "pending" && (
        <div className="glass border-l-2 border-amber-400 p-5 text-sm">
          <div className="flex gap-3">
            <HelpCircle className="size-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-amber-300">Awaiting trainer approval</p>
              <p className="mt-1 text-pretty text-muted-foreground">
                RM reviews every account. You'll get an email as soon as you're activated — usually
                the same day.
              </p>
            </div>
          </div>
        </div>
      )}

      {status === "denied" && (
        <div className="glass border-l-2 border-red-500 p-5 text-sm">
          <p className="font-semibold text-red-400">Account not approved</p>
          <p className="mt-1 text-pretty text-muted-foreground">
            Please contact RM directly for more information.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/book" className="glass min-h-[104px] p-4 hover:bg-white/[0.08]">
          <CalendarPlus className="size-6 text-[color:var(--neon-cyan)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold">Book a session</p>
          <p className="text-xs text-muted-foreground">Pick your slot</p>
        </Link>
        <Link to="/health" className="glass min-h-[104px] p-4 hover:bg-white/[0.08]">
          <HeartPulse className="size-6 text-[color:var(--neon-magenta)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold">Health profile</p>
          <p className="text-xs text-muted-foreground">Injuries & allergies</p>
        </Link>
      </div>

      <SpotlightTour
        steps={DASHBOARD_GUIDE}
        open={guide.open}
        onOpenChange={guide.setOpen}
        onComplete={guide.markSeen}
      />
    </div>
  );
}

function countdown(dateKey: string, start: string) {
  const hours = hoursUntil(dateKey, start.slice(0, 5));
  if (hours < 0) return "now";
  if (hours < 1) return `in ${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 24) return `in ${Math.round(hours)}h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

function Metric({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="glass p-3 text-center">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold tabular-nums">
        {value}
        {unit && <span className="ml-0.5 text-xs text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: "pending" | "active" | "denied" }) {
  const map = {
    pending: {
      text: "Pending approval",
      cls: "bg-amber-500/15 text-amber-300 border border-amber-400/40",
    },
    active: {
      text: "Active",
      cls: "bg-emerald-500/15 text-emerald-400 border border-emerald-400/40",
    },
    denied: { text: "Denied", cls: "bg-red-500/15 text-red-400 border border-red-500/40" },
  } as const;
  const s = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${s.cls}`}
    >
      <CheckCircle2 className="size-3.5" aria-hidden="true" /> {s.text}
    </span>
  );
}
