import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  DollarSign,
  Receipt,
  ShoppingCart,
  TrendingUp,
  X,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { downloadCsv } from "@/lib/csv";
import { useMyOrg } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/revenue")({
  component: RevenuePage,
});

type OrderRow = {
  id: string;
  event_id: string;
  customer_email: string;
  total_amount: number;
  paystack_reference: string | null;
  status: string;
  created_at: string;
  // joined from tickets
  buyer_name: string | null;
  ticket_code: string | null;
  quantity: number;
  // joined from events
  event_title: string;
  event_starts_at: string | null;
};

type EventStat = {
  event_id: string;
  title: string;
  starts_at: string | null;
  revenue: number;
  tickets_sold: number;
  order_count: number;
};

function RevenuePage() {
  const { org } = useMyOrg();
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const revenue = useQuery({
    queryKey: ["organization-revenue-v2", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const [ordersResult, eventsResult] = await Promise.all([
        supabase
          .from("orders")
          .select(
            "id, event_id, customer_email, total_amount, paystack_reference, status, created_at",
          )
          .eq("organization_id", org!.id)
          .in("status", ["paid", "pending"])
          .order("created_at", { ascending: false }),
        supabase.from("events").select("id, title, starts_at").eq("organization_id", org!.id),
      ]);
      if (ordersResult.error) throw ordersResult.error;
      if (eventsResult.error) throw eventsResult.error;

      const orders = ordersResult.data ?? [];
      const events = eventsResult.data ?? [];
      const eventMap = new Map(events.map((e) => [e.id, e]));

      // Fetch first ticket per order to get buyer_name, ticket_code, quantity
      const orderIds = orders.map((o) => o.id);
      const ticketRows: {
        order_id: string | null;
        buyer_name: string;
        ticket_code: string;
        quantity: number;
      }[] = [];
      if (orderIds.length > 0) {
        for (let offset = 0; offset < orderIds.length; offset += 500) {
          const chunk = orderIds.slice(offset, offset + 500);
          const { data, error } = await supabase
            .from("tickets")
            .select("order_id, buyer_name, ticket_code, quantity")
            .in("order_id", chunk);
          if (error) throw error;
          ticketRows.push(...(data ?? []));
        }
      }
      // Map: order_id → first ticket (representative)
      const ticketByOrder = new Map<
        string,
        { buyer_name: string; ticket_code: string; quantity: number }
      >();
      for (const t of ticketRows) {
        if (t.order_id && !ticketByOrder.has(t.order_id)) {
          ticketByOrder.set(t.order_id, {
            buyer_name: t.buyer_name,
            ticket_code: t.ticket_code,
            quantity: t.quantity,
          });
        }
      }

      const enrichedOrders: OrderRow[] = orders.map((order) => {
        const event = eventMap.get(order.event_id);
        const ticket = ticketByOrder.get(order.id);
        return {
          ...order,
          event_title: event?.title ?? "Event",
          event_starts_at: event?.starts_at ?? null,
          buyer_name: ticket?.buyer_name ?? null,
          ticket_code: ticket?.ticket_code ?? null,
          quantity: ticket?.quantity ?? 1,
        };
      });

      // KPIs — only from PAID orders
      const paidOrders = enrichedOrders.filter((o) => o.status === "paid");
      const totalRevenue = paidOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
      const ticketsSold = paidOrders.reduce((sum, o) => sum + o.quantity, 0);
      const paidOrderCount = paidOrders.length;
      const avgOrderValue = paidOrderCount > 0 ? totalRevenue / paidOrderCount : 0;

      // Sales by event — only PAID
      const eventTotals = new Map<string, EventStat>();
      for (const order of paidOrders) {
        const existing = eventTotals.get(order.event_id) ?? {
          event_id: order.event_id,
          title: order.event_title,
          starts_at: order.event_starts_at,
          revenue: 0,
          tickets_sold: 0,
          order_count: 0,
        };
        existing.revenue += Number(order.total_amount);
        existing.tickets_sold += order.quantity;
        existing.order_count += 1;
        eventTotals.set(order.event_id, existing);
      }

      return {
        orders: enrichedOrders,
        eventStats: [...eventTotals.values()].sort((a, b) => b.revenue - a.revenue),
        kpi: { totalRevenue, ticketsSold, paidOrderCount, avgOrderValue },
      };
    },
  });

  // All unique events that appear in orders (for the dropdown)
  const eventOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const o of revenue.data?.orders ?? []) {
      if (!seen.has(o.event_id)) seen.set(o.event_id, o.event_title);
    }
    return [...seen.entries()];
  }, [revenue.data]);

  // Client-side filtering of transactions
  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase();
    return (revenue.data?.orders ?? []).filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (eventFilter && order.event_id !== eventFilter) return false;
      if (q) {
        const haystack = [
          order.buyer_name ?? "",
          order.customer_email,
          order.ticket_code ?? "",
          order.paystack_reference ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [revenue.data, search, eventFilter, statusFilter]);

  const hasActiveFilter = !!search || !!eventFilter || statusFilter !== "all";

  function clearFilters() {
    setSearch("");
    setEventFilter("");
    setStatusFilter("all");
  }

  async function copyCode(id: string, code: string) {
    await navigator.clipboard.writeText(code);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
  }

  function exportCsv() {
    downloadCsv(
      "eventhub-transactions.csv",
      [
        "Date",
        "Event",
        "Buyer",
        "Email",
        "Qty",
        "Amount (GHS)",
        "Status",
        "Ticket Code",
        "Paystack Ref",
      ],
      filteredOrders.map((o) => [
        new Date(o.created_at).toLocaleString(),
        o.event_title,
        o.buyer_name ?? "",
        o.customer_email,
        o.quantity,
        Number(o.total_amount).toFixed(2),
        o.status,
        o.ticket_code ?? "",
        o.paystack_reference ?? "",
      ]),
    );
  }

  const kpi = revenue.data?.kpi;

  const kpiCards = [
    {
      label: "Total Gross Revenue",
      value: kpi
        ? `GHS ${kpi.totalRevenue.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : "—",
      icon: DollarSign,
      note: "From paid orders only",
    },
    {
      label: "Tickets Sold",
      value: kpi ? kpi.ticketsSold.toLocaleString() : "—",
      icon: TrendingUp,
      note: "Total paid ticket quantity",
    },
    {
      label: "Paid Orders",
      value: kpi ? kpi.paidOrderCount.toLocaleString() : "—",
      icon: ShoppingCart,
      note: "Completed transactions",
    },
    {
      label: "Avg. Order Value",
      value: kpi
        ? `GHS ${kpi.avgOrderValue.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : "—",
      icon: Receipt,
      note: "Revenue ÷ paid orders",
    },
  ];

  return (
    <>
      <DashboardHeader eyebrow="Revenue" title="Sales and Transactions">
        <Button variant="outline" onClick={exportCsv} disabled={filteredOrders.length === 0}>
          <Download />
          Export CSV
        </Button>
      </DashboardHeader>
      <DashboardContent>
        {/* 1 · KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpiCards.map(({ label, value, icon: Icon, note }) => (
            <div key={label} className="rounded-xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {label}
                </p>
                <Icon className="size-4 shrink-0 text-primary" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold leading-tight">
                {revenue.isLoading ? "—" : value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{note}</p>
            </div>
          ))}
        </div>

        {/* 2 · Sales by Event */}
        <section className="mt-8">
          <h2 className="font-display text-xl font-semibold">Sales by Event</h2>
          {revenue.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          ) : revenue.data?.eventStats.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No paid sales yet.</p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {revenue.data?.eventStats.map((event) => (
                <Link
                  key={event.event_id}
                  to="/dashboard/tickets"
                  search={{ event: event.event_id } as never}
                  className="group flex flex-col rounded-xl border border-border bg-card p-4 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-semibold leading-snug text-foreground">
                      {event.title}
                    </h3>
                    <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                      GHS{" "}
                      {event.revenue.toLocaleString("en-GH", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  {event.starts_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(event.starts_at).toLocaleDateString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {event.tickets_sold} ticket{event.tickets_sold !== 1 ? "s" : ""} sold ·{" "}
                    {event.order_count} order{event.order_count !== 1 ? "s" : ""}
                  </p>
                  <p className="mt-3 flex items-center gap-1 text-xs font-semibold text-primary transition-gap group-hover:gap-2">
                    View orders <ArrowRight className="size-3" />
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 3 · Recent Transactions */}
        <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">Transactions</h2>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" /> Clear filters
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buyer, email, ticket code…"
                aria-label="Search transactions"
                className="pl-9"
              />
            </div>
            <div className="relative">
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                aria-label="Filter by event"
                className="h-10 w-full appearance-none rounded-lg border border-input bg-background py-2 pl-3 pr-9 text-sm sm:min-w-48"
              >
                <option value="">All Events</option>
                {eventOptions.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "paid" | "pending")}
                aria-label="Filter by status"
                className="h-10 w-full appearance-none rounded-lg border border-input bg-background py-2 pl-3 pr-9 text-sm sm:min-w-36"
              >
                <option value="all">All Statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3 text-center">Qty</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Ticket Code</th>
                  <th className="px-4 py-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-secondary/20">
                    <td className="px-4 py-3">
                      <p className="font-medium">{order.buyer_name ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">{order.customer_email}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{order.event_title}</td>
                    <td className="px-4 py-3 text-center text-sm">{order.quantity}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      GHS {Number(order.total_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      {order.status === "paid" ? (
                        <span className="inline-flex rounded-full bg-success/10 px-2 py-1 text-[10px] font-semibold text-success">
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {order.ticket_code ? (
                        <div className="flex items-center gap-1">
                          <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px]">
                            {order.ticket_code}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyCode(order.id, order.ticket_code!)}
                            aria-label={`Copy ticket code ${order.ticket_code}`}
                            className="rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {copiedId === order.id ? (
                              <Check className="size-3" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(order.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                ))}
                {!revenue.isLoading && filteredOrders.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-muted-foreground"
                    >
                      {hasActiveFilter
                        ? "No transactions match these filters."
                        : "No transactions to show."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Showing {filteredOrders.length} transaction{filteredOrders.length !== 1 ? "s" : ""}
            {hasActiveFilter ? " (filtered)" : ""}
          </p>
        </section>

        {/* 4 · Clear test data — flagged */}
        {/* ⚠️  "Clear test data" requires a scoped database RPC function to safely delete only
            a given org's test orders/tickets without touching production data. No such function
            exists yet (expire_pending_orders is the only fn). Flagging back to you: if you want
            this, a new Supabase RPC like `delete_org_test_data(org_id uuid)` needs to be created
            with appropriate RLS/ownership checks before it can be safely wired here. */}
      </DashboardContent>
    </>
  );
}
