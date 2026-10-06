import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Image,
  LogOut,
  QrCode,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth";
import { brandStyle, useMyOrg } from "@/lib/org";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — EventHub" }] }),
  component: DashboardLayout,
});

const navigation = [
  { to: "/dashboard", label: "Overview", icon: BarChart3, exact: true },
  { to: "/dashboard/events", label: "Events", icon: CalendarDays },
  { to: "/dashboard/tickets", label: "Attendees", icon: Search },
  { to: "/dashboard/checkin", label: "Check-in", icon: QrCode },
  { to: "/dashboard/revenue", label: "Revenue", icon: CircleDollarSign, exact: true },
  { to: "/dashboard/gallery", label: "Photos", icon: Image },
  { to: "/dashboard/events/trash", label: "Trash", icon: Image, exact: true },
  { to: "/dashboard/team", label: "Team", icon: Users },
  { to: "/dashboard/settings", label: "Settings", icon: Settings },
] as const;

function DashboardLayout() {
  const navigate = useNavigate();
  const isEventTrash = useRouterState({
    select: (state) => state.location.pathname === "/dashboard/events/trash",
  });
  const { org, role, error, loading } = useMyOrg();

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      toast.error(signOutError.message);
      return;
    }
    navigate({ to: "/login", replace: true });
  }

  if (loading) return <CenteredMessage text="Loading your workspace..." />;
  if (error) return <CenteredMessage text={`Could not load your organization: ${error.message}`} />;
  if (!org || !role || role === "platform_admin") {
    return <CenteredMessage text="You are not a member of an organization." />;
  }
  if (org.status !== "active") {
    return <CenteredMessage text="This organization workspace is currently unavailable." />;
  }

  return (
    <div
      className="org-themed min-h-screen bg-background md:grid md:grid-cols-[12rem_1fr]"
      style={brandStyle(org.brand_palette)}
    >
      <aside className="border-b border-sidebar-border bg-sidebar md:flex md:min-h-screen md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-4 md:block md:px-3">
          <Brand to="/dashboard" />
          <div className="flex items-center gap-1 md:hidden">
            <Link
              to="/o/$slug"
              params={{ slug: org.slug }}
              className="inline-flex items-center gap-2 px-2 py-2 text-sm font-medium text-foreground"
            >
              <ArrowLeft className="size-4" />
              Back
            </Link>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
        </div>
        <div className="hidden border-y border-sidebar-border px-3 py-4 md:block">
          <p className="truncate font-display font-semibold">{org.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {role === "org_owner" ? "Owner" : "Team member"}
          </p>
        </div>
        <nav className="flex flex-col gap-1 px-3 pb-3 md:flex-1 md:py-5">
          {navigation.map((item) => {
            const { to, label, icon: Icon } = item;
            return (
              <Link
                key={to}
                to={to}
                activeOptions={{
                  exact: "exact" in item ? item.exact : to === "/dashboard/events" && isEventTrash,
                }}
                activeProps={{ className: "org-nav-active text-sidebar-primary-foreground" }}
                className="inline-flex shrink-0 items-center gap-3 rounded-r-md border-l-2 border-transparent px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden justify-start border-t border-sidebar-border p-3 md:flex">
          <ProfileMenu orgSlug={org.slug} />
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}

function ProfileMenu({ orgSlug }: { orgSlug: string }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { user } = useSession();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isDashboardRoute = pathname.startsWith("/dashboard");
  const metadataName = user?.user_metadata["full_name"];
  const fullName = typeof metadataName === "string" ? metadataName.trim() : "";
  const initial = fullName.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || "?";

  useEffect(() => {
    function closeMenu(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, []);

  async function signOut() {
    setOpen(false);
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(error.message);
      return;
    }
    void navigate({ to: "/login", replace: true });
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label="Open profile menu"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {initial}
      </button>
      {open && (
        <div className="absolute bottom-11 left-0 z-50 w-64 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
          <div className="border-b border-border px-3 pb-3">
            <p className="truncate font-medium">{fullName || "Organizer profile"}</p>
            <p className="mt-1 break-all text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <div className="mt-2 space-y-1">
            <button
              type="button"
              disabled={isDashboardRoute}
              onClick={() => {
                setOpen(false);
                void navigate({ to: "/dashboard" });
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-accent/10 disabled:cursor-default disabled:opacity-40"
            >
              Dashboard
            </button>
            <a
              href={`/o/${encodeURIComponent(orgSlug)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm hover:bg-accent/10"
            >
              View site
            </a>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DashboardHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="org-header border-b border-border/60 bg-card/60 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex max-w-6xl items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">{title}</h1>
        </div>
        {children}
      </div>
    </header>
  );
}

export function DashboardContent({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</div>;
}

function CenteredMessage({ text }: { text: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 text-sm text-muted-foreground">
      {text}
    </div>
  );
}
