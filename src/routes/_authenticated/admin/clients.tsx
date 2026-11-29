import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, Search, UserX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar } from "@/components/Avatar";
import { calcBMI, bmiCategory } from "@/lib/health-utils";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

type Client = {
  id: string;
  full_name: string;
  phone: string | null;
  status: "pending" | "active" | "denied";
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  avatar_url: string | null;
};
type Health = { injuries: string; allergies: string; notes: string } | null;

export const Route = createFileRoute("/_authenticated/admin/clients")({
  component: AdminClients,
});

function AdminClients() {
  const [rows, setRows] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [health, setHealth] = useState<Health>(null);
  const [bookings, setBookings] = useState<Array<{ slot_date: string; slot_start: string }>>([]);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (row) =>
        row.full_name.toLowerCase().includes(term) ||
        (row.phone ?? "").toLowerCase().includes(term) ||
        row.status.includes(term),
    );
  }, [rows, query]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("profiles")
        .select("id,full_name,phone,status,age,height_cm,weight_kg,avatar_url")
        .order("created_at", { ascending: false });
      setRows((data as Client[] | null) ?? []);
      setLoading(false);
    })();
  }, []);

  async function open(id: string) {
    setOpenId(id);
    const [{ data: h }, { data: b }] = await Promise.all([
      supabase
        .from("health_profiles")
        .select("injuries,allergies,notes")
        .eq("user_id", id)
        .maybeSingle(),
      supabase
        .from("bookings")
        .select("slot_date,slot_start")
        .eq("user_id", id)
        .order("slot_date", { ascending: false })
        .limit(10),
    ]);
    setHealth((h as Health) ?? { injuries: "", allergies: "", notes: "" });
    setBookings(b ?? []);
  }

  if (loading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 rounded-lg" />
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[76px] rounded-lg" />
        ))}
      </div>
    );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Admin · clients
        </p>
        <h1 className="mt-1 font-display text-4xl font-bold tracking-tight sm:text-5xl">Clients</h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          {rows.length} total · tap a client to see their health and sessions.
        </p>
      </div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, phone or status"
          aria-label="Search clients"
          className="h-12 rounded-lg border-white/12 bg-white/[0.04] pl-11 text-base"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="glass p-6 text-center">
          <UserX className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-display text-xl font-bold">
            {rows.length === 0 ? "No clients yet" : "No matches"}
          </p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            {rows.length === 0
              ? "Clients appear here as soon as they sign up."
              : "Try a shorter search, or clear the box to see everyone."}
          </p>
        </div>
      ) : (
        filtered.map((c) => {
          const bmi = calcBMI(c.height_cm, c.weight_kg);
          const cat = bmiCategory(bmi);
          const opened = openId === c.id;
          const statusCls =
            c.status === "active"
              ? "text-emerald-400"
              : c.status === "denied"
                ? "text-red-400"
                : "text-amber-300";
          return (
            <div key={c.id} className="glass">
              <button
                onClick={() => (opened ? setOpenId(null) : open(c.id))}
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                <Avatar url={c.avatar_url} name={c.full_name} size={56} />
                <div className="flex-1 min-w-0">
                  <p className="font-display text-xl font-bold tracking-wide">{c.full_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.phone ?? "no phone"} ·{" "}
                    <span className={`capitalize font-semibold ${statusCls}`}>{c.status}</span>
                  </p>
                </div>
                <span
                  className={`hidden rounded-full border px-3 py-1 text-xs font-semibold sm:inline ${cat.cls}`}
                >
                  BMI {bmi ?? "–"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-muted-foreground transition-transform ${opened ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
              {opened && (
                <div className="border-t border-white/10 p-4 text-sm">
                  <div className="grid grid-cols-4 gap-3 text-sm text-muted-foreground">
                    <Stat label="Age" v={c.age} />
                    <Stat label="Height" v={c.height_cm ? `${c.height_cm}cm` : null} />
                    <Stat label="Weight" v={c.weight_kg ? `${c.weight_kg}kg` : null} />
                    <Stat label="BMI" v={bmi} highlight={cat.cls} />
                  </div>
                  <div
                    className={`mt-4 rounded-lg border px-4 py-3 text-base font-semibold ${cat.cls}`}
                  >
                    {cat.label}
                  </div>
                  <div className="mt-3 space-y-2">
                    <Section title="Injuries" value={health?.injuries} danger />
                    <Section title="Allergies" value={health?.allergies} danger />
                    <Section title="Notes" value={health?.notes} />
                  </div>
                  <div className="mt-5">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                      Recent sessions
                    </p>
                    {bookings.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No bookings yet.</p>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {bookings.map((b, i) => (
                          <li key={i}>
                            {new Date(b.slot_date).toLocaleDateString(undefined, {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })}{" "}
                            · {b.slot_start.slice(0, 5)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function Stat({
  label,
  v,
  highlight,
}: {
  label: string;
  v: string | number | null;
  highlight?: string;
}) {
  return (
    <div className={`glass p-3 text-center ${highlight ?? ""}`}>
      <div className="text-xs font-semibold uppercase tracking-wider">{label}</div>
      <div className="mt-1 font-display text-lg tabular-nums">{v ?? "–"}</div>
    </div>
  );
}
function Section({ title, value, danger }: { title: string; value?: string; danger?: boolean }) {
  const has = value?.trim();
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {title}
      </p>
      <p
        className={`mt-0.5 text-sm ${
          has && danger ? "text-red-400" : has ? "text-foreground" : "text-muted-foreground"
        }`}
      >
        {has || "—"}
      </p>
    </div>
  );
}
