import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, CalendarPlus, Loader2, Trash2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCancelBooking } from "@/lib/bookings.functions";
import { formatDateKey, formatLongDateKey, isSlotPast } from "@/lib/dates";
import { endTimeOf } from "@/lib/slots";
import {
  GuideButton,
  SpotlightTour,
  useFirstVisitGuide,
  type GuideStep,
} from "@/components/SpotlightTour";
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

type Booking = { id: string; slot_date: string; slot_start: string; period: string };

const SESSIONS_GUIDE: GuideStep[] = [
  {
    target: "bookings-upcoming",
    title: "Your booked sessions",
    body: "Everything coming up. The bin icon asks before it cancels, so no accidents.",
  },
  {
    target: "bookings-past",
    title: "And your history",
    body: "Past sessions stay listed here so you can see how consistent you've been.",
  },
];

export const Route = createFileRoute("/_authenticated/my-bookings")({
  component: MyBookings,
});

function MyBookings() {
  const { user } = Route.useRouteContext();
  const [rows, setRows] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [pending, setPending] = useState(false);
  const guide = useFirstVisitGuide("rm.guide.sessions.v1");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("bookings")
      .select("id,slot_date,slot_start,period")
      .eq("user_id", user.id)
      .order("slot_date", { ascending: true })
      .order("slot_start", { ascending: true });
    if (error) toast.error(error.message);
    setRows((data as Booking[] | null) ?? []);
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelFn = useCancelBooking();

  async function cancel() {
    if (!cancelTarget) return;
    const row = cancelTarget;
    setPending(true);
    try {
      await cancelFn({ data: { date: row.slot_date, start: row.slot_start.slice(0, 5) } });
      setCancelTarget(null);
      toast.success("Cancelled — confirmation emailed");
      await load();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  const upcoming = rows
    .filter((row) => !isSlotPast(row.slot_date, row.slot_start.slice(0, 5)))
    .sort((a, b) => `${a.slot_date}${a.slot_start}`.localeCompare(`${b.slot_date}${b.slot_start}`));
  const past = rows
    .filter((row) => isSlotPast(row.slot_date, row.slot_start.slice(0, 5)))
    .sort((a, b) => `${b.slot_date}${b.slot_start}`.localeCompare(`${a.slot_date}${a.slot_start}`));

  return (
    <div className="space-y-5 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Your sessions</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-balance">My bookings</h1>
        </div>
        <GuideButton onClick={() => guide.setOpen(true)} />
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-[72px] rounded-lg" />
          ))}
        </div>
      ) : (
        <>
          <Group
            title="Upcoming"
            rows={upcoming}
            onCancel={setCancelTarget}
            tourId="bookings-upcoming"
            empty={
              <div className="glass p-5 text-center">
                <p className="text-sm font-semibold">No upcoming sessions</p>
                <p className="mt-1 text-xs text-pretty text-muted-foreground">
                  Mornings cap at 2 clients and evenings at 4, so good slots go quickly.
                </p>
                <Link
                  to="/book"
                  className="btn-neon hover:btn-neon-hover mt-4 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs"
                >
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  Book a session
                </Link>
              </div>
            }
          />
          <Group
            title="Past"
            rows={past}
            tourId="bookings-past"
            empty={
              <div className="glass p-5 text-sm text-muted-foreground">
                No past sessions yet — your history starts with your first booking.
              </div>
            }
          />
        </>
      )}

      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl border-white/15 bg-card p-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl tracking-wide">
              Cancel this session?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              {cancelTarget
                ? `${formatLongDateKey(cancelTarget.slot_date)} at ${cancelTarget.slot_start.slice(0, 5)} will be released for other clients.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className=" gap-2 sm:gap-2">
            <AlertDialogCancel className="mt-0 min-h-11 flex-1 rounded-lg px-4 py-2.5 text-sm">
              Keep it
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={cancel}
              disabled={pending}
              className="min-h-11 flex-1 rounded-lg border border-red-500/50 bg-red-500/20 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/30"
            >
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Cancel session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SpotlightTour
        steps={SESSIONS_GUIDE}
        open={guide.open}
        onOpenChange={guide.setOpen}
        onComplete={guide.markSeen}
      />
    </div>
  );
}

function Group({
  title,
  rows,
  empty,
  onCancel,
  tourId,
}: {
  title: string;
  rows: Booking[];
  empty: React.ReactNode;
  onCancel?: (row: Booking) => void;
  tourId?: string;
}) {
  return (
    <section data-tour={tourId}>
      <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-widest text-muted-foreground">
        {title}
        {rows.length > 0 && (
          <span className="ml-2 font-sans text-[11px] normal-case tracking-normal opacity-70">
            {rows.length}
          </span>
        )}
      </h2>
      {rows.length === 0 ? (
        empty
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.id} className="glass flex items-center gap-3 p-3.5">
              <div className="btn-neon flex size-10 shrink-0 items-center justify-center rounded-lg">
                <CalendarDays className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-semibold leading-tight">
                  {formatDateKey(row.slot_date)}
                </p>
                <p className="text-xs text-muted-foreground">
                  <span className="tabular-nums">{row.slot_start.slice(0, 5)}</span> –{" "}
                  <span className="tabular-nums">{endTimeOf(row.slot_start)}</span> ·{" "}
                  <span className="capitalize">{row.period}</span>
                </p>
              </div>
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(row)}
                  aria-label={`Cancel the session on ${formatLongDateKey(row.slot_date)} at ${row.slot_start.slice(0, 5)}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-red-400"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
