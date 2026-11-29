import { createFileRoute, Outlet, redirect, Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarPlus,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  LogOut,
  ShieldAlert,
  UserRound,
  Users,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";

const CLIENT_ONLY_PREFIXES = ["/dashboard", "/book", "/my-bookings", "/health"];

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user.id)
      .eq("role", "admin")
      .maybeSingle();
    const isAdmin = !!roleRow;
    if (
      isAdmin &&
      CLIENT_ONLY_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(p + "/"))
    ) {
      throw redirect({ to: "/admin" });
    }
    return { user: data.user, isAdmin };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const navigate = useNavigate();
  const { isAdmin } = Route.useRouteContext();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const clientNav = [
    { to: "/dashboard", icon: LayoutDashboard, label: "Home", tour: "nav-dashboard" },
    { to: "/book", icon: CalendarPlus, label: "Book", tour: "nav-book" },
    { to: "/my-bookings", icon: ListChecks, label: "Sessions", tour: "nav-sessions" },
    { to: "/health", icon: HeartPulse, label: "Health", tour: "nav-health" },
  ] as const;

  const adminNav = [
    { to: "/admin", icon: ShieldAlert, label: "Approvals", exact: true },
    { to: "/admin/schedule", icon: CalendarClock, label: "Schedule", exact: true },
    { to: "/admin/clients", icon: Users, label: "Clients", exact: true },
  ] as const;

  const navItems = isAdmin ? adminNav : clientNav;
  const homeHref = isAdmin ? "/admin" : "/dashboard";

  return (
    <div className="min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <header className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4 sm:py-5">
        <Link to={homeHref} className="flex min-w-0 items-center gap-2">
          <div className="btn-neon flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Dumbbell className="size-5" aria-hidden="true" />
          </div>
          <span className="truncate font-display text-lg font-bold">
            RM<span className="text-gradient-neon">.</span>Training
            {isAdmin && (
              <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-widest text-[color:var(--neon-cyan)]">
                Admin
              </span>
            )}
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to="/profile"
            aria-label="Your profile"
            className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/5 hover:text-foreground"
          >
            <UserRound className="size-4.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="glass flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4">
        <Outlet />
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="glass-strong flex items-center justify-around rounded-full p-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                data-tour={"tour" in item ? item.tour : undefined}
                activeOptions={"exact" in item && item.exact ? { exact: true } : undefined}
                className="flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2 text-[10px] font-medium text-muted-foreground transition-colors [&.active]:bg-white/10 [&.active]:text-[color:var(--neon-cyan)]"
                activeProps={{ className: "active" }}
              >
                <Icon className="size-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
