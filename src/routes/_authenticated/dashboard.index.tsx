import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, CircleDollarSign, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMyOrg } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";
import { isEventPast } from "@/lib/event-schedule";

export const Route = createFileRoute("/_authenticated/dashboard/")({ component: OverviewPage });

function OverviewPage() {
  const { org } = useMyOrg();
  const summary = useQuery({
    queryKey: ["organization-dashboard-summary", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, status, sale_cutoff_at, deleted_at")
        .eq("organization_id", org!.id);
      if (error) throw error;
      const events = data ?? [];
      const eventIds = events.map((event) => event.id);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      if (!eventIds.length)
        return {
          events,
          validAttendeeCount: 0,
          revenueThisMonth: 0,
          recentTickets: [] as {
            id: string;
            buyer_name: string;
            created_at: string;
            event_id: string;
            event_title: string;
          }[],
        };

      const [ordersResult, recentResult] = await Promise.all([
        supabase
          .from("orders")
          .select("total_amount")
          .eq("organization_id", org!.id)
          .eq("status", "paid")
          .gte("created_at", monthStart.toISOString()),
        supabase
          .from("tickets")
          .select("id, buyer_name, created_at, event_id")
          .in("event_id", eventIds)
          .eq("status", "valid")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);
      if (ordersResult.error) throw ordersResult.error;
      if (recentResult.error) throw recentResult.error;

      let validAttendeeCount = 0;
      for (let offset = 0; ; offset += 1000) {
        const { data, error: ticketCountError } = await supabase
          .from("tickets")
          .select("quantity")
          .in("event_id", eventIds)
          .eq("status", "valid")
          .order("id")
          .range(offset, offset + 999);
        if (ticketCountError) throw ticketCountError;
        const rows = data ?? [];
        validAttendeeCount += rows.reduce((sum, ticket) => sum + Number(ticket.quantity), 0);
        if (rows.length < 1000) break;
      }
      return {
        events,
        validAttendeeCount,
        revenueThisMonth: (ordersResult.data ?? []).reduce(
          (sum, order) => sum + Number(order.total_amount),
          0,
        ),
        recentTickets: (recentResult.data ?? []).map((ticket) => ({
          ...ticket,
          event_title: events.find((event) => event.id === ticket.event_id)?.title ?? "Event",
        })),
      };
    },
  });

  const events = summary.data?.events ?? [];
  const upcomingEvents = events.filter(
    (event) => event.deleted_at === null && !isEventPast(event.sale_cutoff_at),
  );
  const publishedUpcoming = upcomingEvents.filter((event) => event.status === "published").length;
  const draftUpcoming = upcomingEvents.filter((event) => event.status === "draft").length;
  const cards = [
    {
      label: "Upcoming events",
      value: summary.isLoading ? "—" : String(upcomingEvents.length),
      detail: summary.isLoading
        ? "Loading status counts"
        : `${publishedUpcoming} published · ${draftUpcoming} ${draftUpcoming === 1 ? "draft" : "drafts"}`,
      to: "/dashboard/events/upcoming" as const,
      icon: CalendarDays,
    },
    {
      label: "Attendees",
      value: summary.isLoading ? "—" : String(summary.data?.validAttendeeCount ?? 0),
      to: "/dashboard/tickets" as const,
      icon: Users,
    },
    {
      label: "Revenue",
      value: summary.isLoading
        ? "—"
        : `GHS ${(summary.data?.revenueThisMonth ?? 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      to: "/dashboard/revenue" as const,
      icon: CircleDollarSign,
    },
  ];

  return (
    <>
      <DashboardHeader eyebrow="Overview" title="Good to see you" />
      <DashboardContent>
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map(({ label, value, detail, to, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="group block rounded-xl border border-border bg-card p-5 text-card-foreground shadow-soft transition duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <p className="text-sm font-medium">{label}</p>
                <Icon className="size-5 text-primary" />
              </div>
              <p className="mt-6 font-display text-3xl font-semibold">{value}</p>
              {detail && <p className="mt-2 text-xs text-muted-foreground">{detail}</p>}
              <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary">
                View{" "}
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
              </p>
            </Link>
          ))}
        </div>
        <section className="mt-9">
          <h2 className="font-display text-xl font-semibold">Recent activity</h2>
          <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card px-5">
            {summary.data?.recentTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="flex flex-col justify-between gap-1 py-4 text-sm sm:flex-row sm:items-center"
              >
                <span>
                  <strong>{ticket.buyer_name}</strong> registered for {ticket.event_title}
                </span>
                <time className="text-xs text-muted-foreground">
                  {new Date(ticket.created_at).toLocaleString()}
                </time>
              </div>
            ))}
            {!summary.isLoading && summary.data?.recentTickets.length === 0 && (
              <p className="py-5 text-sm text-muted-foreground">No recent registrations.</p>
            )}
          </div>
        </section>
      </DashboardContent>
    </>
  );
}
