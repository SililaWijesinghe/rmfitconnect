/** Small shared helpers for slot times. */

export function endTimeOf(start: string): string {
  const [hours, minutes] = start.slice(0, 5).split(":").map(Number);
  const total = hours * 60 + minutes + 60;
  const h = String(Math.floor(total / 60) % 24).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function trimTime(start: string): string {
  return start.slice(0, 5);
}
