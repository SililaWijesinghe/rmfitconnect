import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Users,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useBookSlot, useCancelBooking } from "@/lib/bookings.functions";
import { fetchAvailability, slotsForDay, type AvailabilityRow, type Slot } from "@/lib/availability";
import {
  dayLabel,
  formatLongDateKey,
  nextDays,
  toDateKey,
  todayKey,
} from "@/lib/dates";
import {
  GuideButton,
  SpotlightTour,
  useFirstVisitGuide,
  type GuideStep,
} from "@/components/SpotlightTour";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/book")({
  component: BookPage,
});

const BOOK_GUIDE: GuideStep[] = [
  {
    target: "book-dates",
    title: "Start with the day",
    body: "The next 14 days. Today is selected for you, and a dot marks a day with seats left.",
  },
  {
    target: "book-morning",
    title: "Morning sessions",
    body: "06:30 to 09:30, two clients per hour. Tap an open slot to review it first.",
  },
  {
    target: "book-evening",
    title: "Evening sessions",
    body: "15:30 to 21:30, four clients per hour. Full slots lock themselves.",
  },
  {
    target: "book-sessions-link",
    title: "Your bookings live here",
    body: "My sessions lists everything you've booked — and lets you cancel safely.",
  },
];

function BookPage() {
  const { user } = Route.useRouteContext();
  const dates = useMemo(() => nextDays(14), []);
  const [status, setStatus] = useState<"pending" | "active" | "denied" | "loading">("loading");
  const [selectedKey, setSelectedKey] = useState(() => todayKey());
  const [range, setRange] = useState<Map<string, AvailabilityRow>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [target, setTarget] = useState<Slot | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Slot | null>(null);
  const [confirmed, setConfirmed] = useState<Slot | null>(null);
  const guide = useFirstVisitGuide("rm.guide.book.v1");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("status")
        .eq("id", user.id)
        .maybeSingle();
      setStatus((data?.status as "pending" | "active" | "denied") ?? "pending");
    })();
  }, [user.id]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const map = await fetchAvailability(
          toDateKey(dates[0]),
          toDateKey(dates[dates.length - 1]),
        );
        setRange(map);
        setLoadError(null);
      } catch (error) {
        setLoadError((error as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [dates],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Someone else might take a slot while this tab sits open.
  useEffect(() => {
    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") load(true);
    };
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => document.removeEventListener("visibilitychange", refreshOnFocus);
  }, [load]);

  const slots = useMemo(() => slotsForDay(selectedKey, range), [selectedKey, range]);
  const morning = slots.filter((slot) => slot.period === "morning");
  const evening = slots.filter((slot) => slot.period === "evening");
  const openToday = slots.filter((slot) => !slot.full && !slot.past).length;

  const bookSlotFn = useBookSlot();
  const cancelSlotFn = useCancelBooking();

  async function confirmBooking() {
    if (!target) return;
    const slot = target;
    setPendingId(slot.start);
    try {
      await bookSlotFn({ data: { date: slot.date, start: slot.start } });
      setTarget(null);
      setConfirmed(slot);
      toast.success("Session booked");
      await load(true);
    } catch (error) {
      const message = (error as Error).message;
      setTarget(null);
      toast.error(message.includes("Slot full") ? "That slot just filled — pick another." : message);
      await load(true);
    } finally {
      setPendingId(null);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    const slot = cancelTarget;
    setPendingId(slot.start);
    try {
      await cancelSlotFn({ data: { date: slot.date, start: slot.start } });
      setCancelTarget(null);
      setConfirmed(null);
      toast.success("Session cancelled — confirmation emailed");
      await load(true);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Sessions</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-balance">Book a slot</h1>
          <p className="mt-2 max-w-md text-sm text-pretty text-muted-foreground">
            1-hour sessions. Mornings take 2 clients, evenings take 4. Review before you confirm.
          </p>
        </div>
        <GuideButton onClick={() => guide.setOpen(true)} />
      </div>

      {status === "pending" && (
        <div className="glass border-l-2 border-[color:var(--neon-magenta)] p-4 text-sm text-pretty">
          You can browse every slot, but booking unlocks once RM activates your account.
        </div>
      )}

      {status === "denied" && (
        <div className="glass border-l-2 border-red-500 p-4 text-sm text-pretty">
          Your account wasn't approved, so booking is closed. Speak to RM directly if you think that's
          a mistake.
        </div>
      )}

      {confirmed && (
        <div className="rm-pop glass-strong border border-white/25 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                Booking confirmed
              </p>
              <p className="mt-2 font-display text-2xl leading-tight tracking-wide text-balance sm:text-3xl">
                {formatLongDateKey(confirmed.date)}
              </p>
              <p className="rm-tabular mt-1 font-display text-xl">{confirmed.start} – {endTime(confirmed.start)}</p>
              <p className="mt-1 text-xs capitalize text-muted-foreground">
                {confirmed.period} session · 1 hour · with RM
              </p>
            </div>
            <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {[
              "Arrive 10 minutes early to warm up",
              "Bring water, a towel and trainers",
              "Manage it any time in My sessions",
              "Cancel at least 12 hours ahead",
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
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              to="/my-bookings"
              className="text-xs text-[color:var(--neon-cyan)] underline underline-offset-4"
            >
              See it in My sessions →
            </Link>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div data-tour="book-dates">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex gap-2">
            {dates.map((date) => {
              const key = toDateKey(date);
              const active = key === selectedKey;
              const daySlots = slotsForDay(key, range);
              const open = daySlots.filter((slot) => !slot.full && !slot.past).length;
              const isToday = key === todayKey();
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  aria-pressed={active}
                  aria-label={`${dayLabel(date)} ${date.getDate()} — ${open} seats open`}
                  className={cn(
                    "flex min-h-[74px] w-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2.5 transition",
                    active ? "btn-neon" : "glass hover:bg-white/[0.07]",
                  )}
                >
                  <span className="text-[10px] uppercase tracking-wide opacity-75">
                    {isToday ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                  <span className="font-display text-xl font-bold leading-none">{date.getDate()}</span>
                  <span className="text-[10px] opacity-75">
                    {date.toLocaleDateString(undefined, { month: "short" })}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 size-1.5 rounded-full",
                      open === 0
                        ? "bg-red-400/70"
                        : active
                          ? "bg-black/45"
                          : "bg-[color:var(--neon-cyan)]",
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="glass p-5 text-sm">
          <p className="font-semibold text-red-400">Couldn't load availability</p>
          <p className="mt-1 text-pretty text-muted-foreground">{loadError}</p>
          <button
            type="button"
            onClick={() => load()}
            className="glass mt-4 min-h-11 w-full rounded-lg px-4 py-2.5 text-sm hover:bg-white/[0.08]"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {loading ? (
                "Checking seats…"
              ) : openToday === 0 ? (
                <span className="text-amber-300">Fully booked — try another day.</span>
              ) : (
                <>
                  <span className="font-semibold text-foreground">{openToday}</span> seat
                  {openToday === 1 ? "" : "s"} open today
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => load(true)}
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Refresh
            </button>
          </div>

          <SlotSection
            tourId="book-morning"
            title="Morning"
            window="06:30 – 10:30"
            cap={2}
            slots={morning}
            loading={loading}
            canBook={status === "active"}
            pendingId={pendingId}
            onSelect={(slot) => (slot.mine ? setCancelTarget(slot) : setTarget(slot))}
          />
          <SlotSection
            tourId="book-evening"
            title="Evening"
            window="15:30 – 22:30"
            cap={4}
            slots={evening}
            loading={loading}
            canBook={status === "active"}
            pendingId={pendingId}
            onSelect={(slot) => (slot.mine ? setCancelTarget(slot) : setTarget(slot))}
          />
        </>
      )}

      <Link
        to="/my-bookings"
        data-tour="book-sessions-link"
        className="glass flex min-h-12 items-center justify-between rounded-lg px-4 py-3 text-sm hover:bg-white/[0.08]"
      >
        <span className="inline-flex items-center gap-2">
          <CalendarCheck2 className="size-4 text-[color:var(--neon-cyan)]" aria-hidden="true" />
          View my sessions
        </span>
        <span aria-hidden="true">→</span>
      </Link>

      {/* Review before booking */}
      <Dialog open={!!target} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl border-white/15 bg-card p-5">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">Confirm session</DialogTitle>
            <DialogDescription className="text-pretty">
              Check the details, then lock it in.
            </DialogDescription>
          </DialogHeader>
          {target && (
            <dl className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
              <Row label="Day" value={formatLongDateKey(target.date)} />
              <Row label="Time" value={`${target.start} – ${endTime(target.start)}`} />
              <Row label="Length" value="1 hour" />
              <Row label="Type" value={`${target.period === "morning" ? "Morning" : "Evening"} · with RM`} />
              <Row
                label="Seats"
                value={`${target.left} of ${target.cap} left`}
                emphasis={target.left <= 1}
              />
            </dl>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => setTarget(null)}
              className="glass min-h-11 flex-1 rounded-lg px-4 py-2.5 text-sm hover:bg-white/[0.08]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={confirmBooking}
              disabled={pendingId !== null}
              className="btn-neon hover:btn-neon-hover flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm disabled:opacity-60"
            >
              {pendingId ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Confirm
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Guarded cancel */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl border-white/15 bg-card p-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl tracking-wide">
              Cancel this session?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              {cancelTarget
                ? `${formatLongDateKey(cancelTarget.date)} at ${cancelTarget.start} will be released for other clients.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="mt-0 min-h-11 flex-1 rounded-lg px-4 py-2.5 text-sm">
              Keep it
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmCancel}
              disabled={pendingId !== null}
              className="min-h-11 flex-1 rounded-lg border border-red-500/50 bg-red-500/20 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/30"
            >
              {pendingId ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Cancel session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SpotlightTour
        steps={BOOK_GUIDE}
        open={guide.open}
        onOpenChange={guide.setOpen}
        onComplete={guide.markSeen}
      />
    </div>
  );
}

function Row({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-right font-medium text-pretty",
          emphasis ? "text-amber-300" : "text-foreground",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function SlotSection({
  title,
  window: windowLabel,
  cap,
  slots,
  loading,
  canBook,
  pendingId,
  onSelect,
  tourId,
}: {
  title: string;
  window: string;
  cap: number;
  slots: Slot[];
  loading: boolean;
  canBook: boolean;
  pendingId: string | null;
  onSelect: (slot: Slot) => void;
  tourId?: string;
}) {
  return (
    <section data-tour={tourId} aria-label={`${title} sessions`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          {title} <span className="font-sans text-[11px] normal-case tracking-normal opacity-70">{windowLabel}</span>
        </h2>
        <span className="text-[11px] text-muted-foreground">{cap} clients max</span>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[104px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {slots.map((slot) => {
            const busy = pendingId === slot.start;
            const disabled = busy || slot.past || (!slot.mine && (slot.full || !canBook));
            const seatsLabel = slot.mine
              ? "Yours"
              : slot.past
                ? "Passed"
                : slot.full
                  ? "Full"
                  : `${slot.left} left`;
            const stateLabel = slot.mine
              ? "your booking, tap to cancel"
              : slot.past
                ? "already passed"
                : slot.full
                  ? "full"
                  : `${slot.left} of ${slot.cap} seats left`;
            return (
              <button
                key={slot.start}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(slot)}
                aria-label={`${slot.start}, ${stateLabel}`}
                className={cn(
                  "glass flex min-h-[104px] flex-col items-start justify-between gap-2 p-3.5 text-left transition",
                  slot.mine &&
                    "border-[color:var(--neon-cyan)] shadow-[0_0_30px_-8px_var(--neon-cyan)]",
                  !slot.mine && !slot.full && !slot.past && "hover:bg-white/[0.08]",
                  slot.full && !slot.mine && "opacity-55",
                  (slot.past || disabled) && !slot.mine && "opacity-45",
                )}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span className="font-display text-lg font-bold leading-none tabular-nums">
                    {slot.start}
                  </span>
                  {slot.mine ? (
                    <CheckCircle2 className="size-4 shrink-0 text-[color:var(--neon-cyan)]" aria-hidden="true" />
                  ) : slot.full ? (
                    <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>

                <div className="w-full space-y-1.5">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3" aria-hidden="true" />
                    <span className="tabular-nums">
                      {slot.taken}/{slot.cap}
                    </span>
                    <span
                      className={cn(
                        "ml-auto text-[10px] font-semibold uppercase tracking-wide",
                        slot.mine
                          ? "text-[color:var(--neon-cyan)]"
                          : slot.past
                            ? "text-muted-foreground"
                            : slot.full
                              ? "text-red-400"
                              : slot.left === 1
                                ? "text-amber-300"
                                : "text-emerald-400",
                      )}
                    >
                      {busy ? "…" : seatsLabel}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        slot.full ? "bg-red-400/70" : "bg-white/60",
                      )}
                      style={{ width: `${Math.min(100, (slot.taken / slot.cap) * 100)}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function endTime(start: string) {
  const [hours, minutes] = start.split(":").map(Number);
  const end = hours * 60 + minutes + 60;
  const h = String(Math.floor(end / 60) % 24).padStart(2, "0");
  const m = String(end % 60).padStart(2, "0");
  return `${h}:${m}`;
}
