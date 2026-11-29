import { createServerFn, useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const inputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
});

export const bookSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { date: string; start: string }) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    // The capacity count and the insert have to read/write rows the client's own
    // JWT can't see (RLS restricts bookings to the owner), so they normally run
    // through the service-role client. Lovable Cloud only injects
    // SUPABASE_SERVICE_ROLE_KEY into deployed environments, so on localhost we
    // fall back to the equivalent SECURITY DEFINER function if it is installed.
    const hasServiceRole = Boolean(
      process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
    );

    // Check account status via user's own JWT (RLS-enforced)
    const { data: profile, error: profErr } = await context.supabase
      .from("profiles")
      .select("status,full_name")
      .eq("id", context.userId)
      .maybeSingle();
    if (profErr) throw new Error(profErr.message);
    if (!profile || profile.status !== "active") throw new Error("Account not active");

    // Activity notifications: client confirmation + trainer alert. Both are
    // best-effort — a mail outage must never fail a booking.
    const email = (context.claims as { email?: string } | undefined)?.email ?? "";
    const name = profile.full_name || "there";
    async function notifyBooking(bookedPeriod: "morning" | "evening") {
      const { sendBookingConfirmation, sendAdminBookingAlert } = await import("@/lib/email.server");
      await Promise.all([
        sendBookingConfirmation({
          to: email,
          name,
          date: data.date,
          start: data.start,
          period: bookedPeriod,
        }),
        sendAdminBookingAlert({
          name,
          email,
          date: data.date,
          start: data.start,
          period: bookedPeriod,
        }),
      ]);
    }

    // Validate slot window and capacity
    const [h, m] = data.start.split(":").map(Number);
    if (m !== 30) throw new Error("Slots must start at :30");
    const minutes = h * 60 + m;
    let period: "morning" | "evening";
    let cap: number;
    if (minutes >= 6 * 60 + 30 && minutes <= 9 * 60 + 30) {
      period = "morning";
      cap = 2;
    } else if (minutes >= 15 * 60 + 30 && minutes <= 21 * 60 + 30) {
      period = "evening";
      cap = 4;
    } else {
      throw new Error("Invalid time slot");
    }

    if (!hasServiceRole) {
      // Atomic capacity check + insert inside Postgres, bypassing RLS as definer.
      const { data: row, error } = await context.supabase.rpc("book_slot", {
        _date: data.date,
        _start: data.start,
      });
      if (error) {
        if (error.code === "PGRST202") {
          throw new Error(
            "Booking needs the public.book_slot SQL function on this database. " +
              "Apply supabase/migrations/20261126120000_restore_book_slot.sql, or set " +
              "SUPABASE_SERVICE_ROLE_KEY in .env.local and restart the dev server.",
          );
        }
        throw new Error(error.message);
      }
      if (email) await notifyBooking(period);
      return Array.isArray(row) ? row[0] : row;
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { count, error: cntErr } = await supabaseAdmin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("slot_date", data.date)
      .eq("slot_start", data.start);
    if (cntErr) throw new Error(cntErr.message);
    if ((count ?? 0) >= cap) throw new Error("Slot full");

    const { data: row, error: insErr } = await supabaseAdmin
      .from("bookings")
      .insert({
        user_id: context.userId,
        slot_date: data.date,
        slot_start: data.start,
        period,
      })
      .select()
      .single();
    if (insErr) throw new Error(insErr.message);
    if (email) await notifyBooking(period);
    return row;
  });

export function useBookSlot() {
  return useServerFn(bookSlot);
}

export const cancelBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { date: string; start: string }) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    // RLS only lets a client delete their own rows, so ownership is enforced by
    // the database; the server function exists to send the cancellation email.
    const { data: removed, error } = await context.supabase
      .from("bookings")
      .delete()
      .eq("user_id", context.userId)
      .eq("slot_date", data.date)
      .eq("slot_start", data.start)
      .select("id");
    if (error) throw new Error(error.message);
    if (!removed?.length) throw new Error("That session is already gone");

    const email = (context.claims as { email?: string } | undefined)?.email ?? "";
    if (email) {
      const { data: profile } = await context.supabase
        .from("profiles")
        .select("full_name")
        .eq("id", context.userId)
        .maybeSingle();
      const { sendBookingCancellation } = await import("@/lib/email.server");
      await sendBookingCancellation({
        to: email,
        name: profile?.full_name || "there",
        date: data.date,
        start: data.start,
      });
    }

    return { ok: true, cancelled: removed.length };
  });

export function useCancelBooking() {
  return useServerFn(cancelBooking);
}
