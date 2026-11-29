/**
 * Date helpers that stay in the user's own timezone.
 *
 * `Date#toISOString()` converts to UTC first, so for anyone east of UTC a local
 * midnight turns into the previous calendar day. Every booking key in the app
 * must come from `toDateKey` instead.
 */

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date = new Date()): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function nextDays(count: number, from: Date = new Date()): Date[] {
  const base = startOfDay(from);
  return Array.from({ length: count }, (_, index) => addDays(base, index));
}

/** "Today" / "Tomorrow" / "Wed" for the date strip. */
export function dayLabel(date: Date): string {
  const today = startOfDay();
  const target = startOfDay(date);
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

export function formatDateKey(
  key: string,
  options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" },
): string {
  return parseDateKey(key).toLocaleDateString(undefined, options);
}

export function formatLongDateKey(key: string): string {
  return formatDateKey(key, { weekday: "long", day: "numeric", month: "long" });
}

/** "06:30" → 390 */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** True when the slot has already started in the user's timezone. */
export function isSlotPast(dateKey: string, start: string, now: Date = new Date()): boolean {
  if (dateKey < toDateKey(now)) return true;
  if (dateKey > toDateKey(now)) return false;
  return timeToMinutes(start) <= now.getHours() * 60 + now.getMinutes();
}

export function hoursUntil(dateKey: string, start: string, now: Date = new Date()): number {
  const [hours, minutes] = start.split(":").map(Number);
  const at = parseDateKey(dateKey);
  at.setHours(hours, minutes, 0, 0);
  return (at.getTime() - now.getTime()) / 3_600_000;
}
