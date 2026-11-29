import { supabase } from "@/integrations/supabase/client";
import { isSlotPast } from "@/lib/dates";

export const MORNING_TIMES = ["06:30", "07:30", "08:30", "09:30"] as const;
export const EVENING_TIMES = [
  "15:30",
  "16:30",
  "17:30",
  "18:30",
  "19:30",
  "20:30",
  "21:30",
] as const;

export const MORNING_CAP = 2;
export const EVENING_CAP = 4;

export type AvailabilityRow = {
  slot_date: string;
  slot_start: string;
  taken: number;
  cap: number;
  mine: boolean;
};

export type Slot = {
  date: string;
  start: string;
  period: "morning" | "evening";
  cap: number;
  taken: number;
  mine: boolean;
  left: number;
  full: boolean;
  past: boolean;
};

function rowKey(dateKey: string, start: string) {
  return `${dateKey}|${start}`;
}

/**
 * Reads aggregate seat counts for a date range. The function is SECURITY
 * DEFINER so it can count every client's booking without exposing who they are
 * — row-level security only lets a client read their own `bookings` rows.
 */
export async function fetchAvailability(
  fromKey: string,
  toKey: string,
): Promise<Map<string, AvailabilityRow>> {
  const { data, error } = await supabase.rpc("slot_availability", {
    _from: fromKey,
    _to: toKey,
  });
  if (error) throw new Error(error.message);
  const rows = (data as AvailabilityRow[] | null) ?? [];
  return new Map(
    rows.map((row) => [rowKey(row.slot_date, String(row.slot_start).slice(0, 5)), row]),
  );
}

/** Builds the 11 bookable slots for one day from an availability map. */
export function slotsForDay(dateKey: string, map: Map<string, AvailabilityRow>): Slot[] {
  const build = (times: readonly string[], cap: number, period: "morning" | "evening") =>
    times.map<Slot>((start) => {
      const row = map.get(rowKey(dateKey, start));
      const taken = row?.taken ?? 0;
      return {
        date: dateKey,
        start,
        period,
        cap: row?.cap ?? cap,
        taken,
        mine: row?.mine ?? false,
        left: Math.max(0, (row?.cap ?? cap) - taken),
        full: taken >= (row?.cap ?? cap),
        past: isSlotPast(dateKey, start),
      };
    });

  return [
    ...build(MORNING_TIMES, MORNING_CAP, "morning"),
    ...build(EVENING_TIMES, EVENING_CAP, "evening"),
  ];
}
