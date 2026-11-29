import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, User, Users } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { dayLabel, formatLongDateKey, nextDays, toDateKey } from "@/lib/dates";
import { Skeleton } from "@/components/ui/skeleton";

type Row = {
  id: string;
  slot_date: string;
  slot_start: string;
  period: string;
  user_id: string;
  profile?: { full_name: string; phone: string | null };
};

export const Route = createFileRoute("/_authenticated/admin/schedule")({
  component: AdminSchedule,
});

function AdminSchedule() {
  const dates = useMemo(() => nextDays(7), []);
  const [selected, setSelected] = useState(() => dates[0]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const key = toDateKey(selected);
      const { data } = await supabase
        .from("bookings")
        .select("id,slot_date,slot_start,period,user_id")
        .eq("slot_date", key)
        .order("slot_start", { ascending: true });
      const bookings = (data as Row[] | null) ?? [];
      if (bookings.length) {
        const ids = [...new Set(bookings.map((b) => b.user_id))];
        const { data: profs } = await supabase
          .from("profiles")
          .select("id,full_name,phone")
          .in("id", ids);
        const map = new Map((profs ?? []).map((p) => [p.id, p]));
        for (const b of bookings) {
          const p = map.get(b.user_id);
          if (p) b.profile = { full_name: p.full_name, phone: p.phone };
        }
      }
      setRows(bookings);
      setLoading(false);
    })();
  }, [selected]);

  const grouped = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const k = r.slot_start.slice(0, 5);
      (m.get(k) ?? m.set(k, []).get(k)!).push(r);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);

  const total = rows.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
            Admin · schedule
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            {formatLongDateKey(toDateKey(selected))}
          </h1>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden="true" />
          <span className="font-display text-xl font-bold tabular-nums text-foreground">{total}</span> booked
        </span>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex gap-2">
          {dates.map((d) => {
            const active = toDateKey(d) === toDateKey(selected);
            return (
              <button
                key={toDateKey(d)}
                type="button"
                onClick={() => setSelected(d)}
                aria-pressed={active}
                aria-label={`${dayLabel(d)} ${d.getDate()}`}
                className={`flex min-h-[80px] w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-3 text-center ${
                  active ? "btn-neon" : "glass"
                }`}
              >
                <div className="text-xs font-semibold uppercase opacity-70">{dayLabel(d)}</div>
                <div className="font-display text-3xl font-bold tabular-nums leading-none">{d.getDate()}</div>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-28 rounded-lg" />
        </div>
      ) : grouped.length === 0 ? (
                  <div className="glass p-8 text-center">
            <p className="font-display text-2xl font-bold">Nothing booked</p>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              This day is clear — morning takes 2 clients, evening takes 4.
            </p>
          </div>
      ) : (
        grouped.map(([time, list]) => (
          <div key={time} className="glass-strong p-4">
            <div className="flex items-center gap-3">
              <CalendarDays className="size-5 text-[color:var(--neon-cyan)]" />
              <span className="font-display text-2xl font-bold tracking-wide">{time}</span>
              <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-xs text-muted-foreground">
                <span className="font-display text-base font-bold tabular-nums text-foreground">
                  {list.length}
                </span>
                /{list[0].period === "morning" ? 2 : 4}
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {list.map((r) => (
                <div key={r.id} className="flex items-center gap-2.5 text-base">
                  <User className="size-4 text-muted-foreground" />
                  <span className="font-medium">{r.profile?.full_name ?? "Unknown"}</span>
                  {r.profile?.phone && (
                    <span className="text-sm text-muted-foreground">· {r.profile.phone}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
