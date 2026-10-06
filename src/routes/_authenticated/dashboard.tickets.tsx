import { createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, Download, FileDown, Search, Ticket, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TicketQrCode } from "@/components/ticket-qr-code";
import { supabase } from "@/integrations/supabase/client";
import { downloadCsv } from "@/lib/csv";
import { useMyOrg } from "@/lib/org";
import { downloadTicketPdf, type TicketPdfData } from "@/lib/ticket-pdf";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/tickets")({
  component: TicketsPage,
});

const PAGE_SIZE = 50;
type StatusFilter = "all" | "paid" | "free" | "checked-in";
type TicketRecord = {
  id: string;
  event_id: string;
  ticket_tier_id: string;
  ticket_code: string;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  check_in_count: number;
  quantity: number;
  status: "valid" | "used" | "cancelled";
  payment_status: "free" | "pending" | "paid";
  created_at: string;
};
type RosterRow = TicketRecord & {
  event_title: string;
  event_starts_at: string;
  event_venue: string | null;
  ticket_tier_name: string;
  ticket_price: number;
  admits_per_ticket: number;
};

export function TicketsPage({ initialFilter = "all" }: { initialFilter?: StatusFilter } = {}) {
  const { org } = useMyOrg();
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialFilter);
  const [selected, setSelected] = useState<string[]>([]);
  const [detailTicket, setDetailTicket] = useState<RosterRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  useEffect(() => setStatusFilter(initialFilter), [initialFilter]);

  const events = useQuery({
    queryKey: ["attendee-events", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, starts_at, venue")
        .eq("organization_id", org!.id)
        .order("starts_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const eventIds = (events.data ?? []).map((event) => event.id);
  const eventNames = useMemo(
    () => new Map((events.data ?? []).map((event) => [event.id, event])),
    [events.data],
  );

  const stats = useQuery({
    queryKey: ["attendee-stats", org?.id, eventIds.join(",")],
    enabled: !!org?.id && events.isSuccess,
    queryFn: async () => {
      const totals = { attendees: 0, checkedIn: 0, paid: 0, free: 0 };
      if (eventIds.length === 0) return totals;
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("tickets")
          .select("quantity, status, payment_status")
          .in("event_id", eventIds)
          .order("id")
          .range(offset, offset + 999);
        if (error) throw error;
        const rows = data ?? [];
        for (const row of rows) {
          const quantity = Number(row.quantity);
          if (row.status === "valid") totals.attendees += quantity;
          if (row.payment_status === "paid") totals.paid += quantity;
          if (row.payment_status === "free") totals.free += quantity;
          if (row.status === "used") totals.checkedIn += quantity;
        }
        if (rows.length < 1000) break;
      }
      return totals;
    },
  });

  async function fetchRosterPage(offset: number, pageSize: number): Promise<RosterRow[]> {
    if (!org || !eventIds.length) return [];
    let query = supabase
      .from("tickets")
      .select(
        "id, event_id, ticket_tier_id, ticket_code, buyer_name, buyer_email, buyer_phone, check_in_count, quantity, status, payment_status, created_at",
      )
      .in("event_id", eventIds);
    if (eventFilter) query = query.eq("event_id", eventFilter);
    if (statusFilter === "paid") query = query.eq("payment_status", "paid");
    if (statusFilter === "free") query = query.eq("payment_status", "free");
    if (statusFilter === "checked-in") query = query.eq("status", "used");
    const term = search.trim().replace(/[%,():\\"]/g, " ");
    if (term)
      query = query.or(
        `buyer_name.ilike.%${term}%,buyer_email.ilike.%${term}%,ticket_code.ilike.%${term}%`,
      );
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const tickets = (data ?? []) as TicketRecord[];
    if (!tickets.length) return [];
    const tierIds = [...new Set(tickets.map((ticket) => ticket.ticket_tier_id))];
    const { data: tiers, error: tierError } = await supabase
      .from("ticket_tiers")
      .select("id, name, price, admits_per_ticket")
      .in("id", tierIds);
    if (tierError) throw tierError;
    const tierMap = new Map((tiers ?? []).map((tier) => [tier.id, tier]));
    return tickets.map((ticket) => {
      const event = eventNames.get(ticket.event_id);
      const tier = tierMap.get(ticket.ticket_tier_id);
      return {
        ...ticket,
        event_title: event?.title ?? "Event",
        event_starts_at: event?.starts_at ?? "",
        event_venue: event?.venue ?? null,
        ticket_tier_name: tier?.name ?? "Ticket",
        ticket_price: Number(tier?.price ?? 0),
        admits_per_ticket: Number(tier?.admits_per_ticket ?? 1),
      };
    });
  }

  const roster = useInfiniteQuery({
    queryKey: ["attendee-roster", org?.id, eventIds.join(","), eventFilter, statusFilter, search],
    enabled: !!org?.id && events.isSuccess,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchRosterPage(pageParam, PAGE_SIZE),
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === PAGE_SIZE ? pages.reduce((sum, page) => sum + page.length, 0) : undefined,
  });
  const rows = roster.data?.pages.flat() ?? [];
  const attendanceRate = stats.data?.attendees
    ? Math.round((stats.data.checkedIn / stats.data.attendees) * 100 * 10) / 10
    : 0;
  const currentVisibleIds = rows.map((row) => row.id);
  const allVisibleSelected =
    currentVisibleIds.length > 0 && currentVisibleIds.every((id) => selected.includes(id));

  function toggleAllVisible(checked: boolean) {
    setSelected((current) => {
      let next = [...current];
      for (const id of currentVisibleIds) {
        if (checked && !next.includes(id)) next.push(id);
        else if (!checked) next = next.filter((existing) => existing !== id);
      }
      return next;
    });
  }

  async function copyTicketCode(ticket: RosterRow) {
    await navigator.clipboard.writeText(ticket.ticket_code);
    setCopiedId(ticket.id);
    window.setTimeout(
      () => setCopiedId((current) => (current === ticket.id ? null : current)),
      1500,
    );
  }

  function downloadPdf(ticket: RosterRow) {
    const pdf: TicketPdfData = {
      eventTitle: ticket.event_title,
      venue: ticket.event_venue,
      startsAt: ticket.event_starts_at,
      buyerName: ticket.buyer_name,
      buyerEmail: ticket.buyer_email,
      buyerPhone: ticket.buyer_phone,
      ticketTierName: ticket.ticket_tier_name,
      quantity: ticket.quantity,
      status: ticket.status,
      paymentStatus: ticket.payment_status,
      ticketCode: ticket.ticket_code,
    };
    void downloadTicketPdf(pdf);
  }

  async function exportCsv() {
    if (!org) return;
    const allRows: RosterRow[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await fetchRosterPage(offset, 1000);
      allRows.push(...page);
      if (page.length < 1000) break;
    }
    downloadCsv(
      "eventhub-attendees.csv",
      [
        "Buyer name",
        "Email",
        "Phone",
        "Event",
        "Event date",
        "Venue",
        "Ticket tier",
        "Price (GHS)",
        "Quantity",
        "Ticket code",
        "Registration status",
        "Payment status",
        "Created",
      ],
      allRows.map((ticket) => [
        ticket.buyer_name,
        ticket.buyer_email,
        ticket.buyer_phone,
        ticket.event_title,
        ticket.event_starts_at,
        ticket.event_venue,
        ticket.ticket_tier_name,
        ticket.ticket_price,
        ticket.quantity,
        ticket.ticket_code,
        ticket.status,
        ticket.payment_status,
        ticket.created_at,
      ]),
    );
  }

  const cards: {
    label: string;
    value: number;
    icon: React.ElementType;
    note: string | null;
    filter: StatusFilter;
  }[] = [
    {
      label: "Total Attendees",
      value: stats.data?.attendees ?? 0,
      icon: Users,
      note: null,
      filter: "all",
    },
    {
      label: "Checked In",
      value: stats.data?.checkedIn ?? 0,
      icon: Check,
      note: `${attendanceRate}% attendance rate`,
      filter: "checked-in",
    },
    {
      label: "Paid Ticket Holders",
      value: stats.data?.paid ?? 0,
      icon: Ticket,
      note: null,
      filter: "paid",
    },
    { label: "Free RSVPs", value: stats.data?.free ?? 0, icon: Users, note: null, filter: "free" },
  ];
  const tabs: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Paid Tickets", value: "paid" },
    { label: "Free RSVP", value: "free" },
    { label: "Checked In", value: "checked-in" },
  ];

  console.log("RENDER: selected array is now:", selected);

  return (
    <>
      <DashboardHeader eyebrow="Attendees" title="Attendees Roster" />
      <DashboardContent>
        <p className="-mt-3 mb-5 text-sm text-muted-foreground">
          Complete overview of registered guests and ticket holders across your events.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, value, note, icon: Icon, filter }) => (
            <button
              key={label}
              type="button"
              onClick={() => setStatusFilter(filter)}
              className="group block w-full text-left rounded-xl border border-border bg-card p-4 text-card-foreground shadow-soft transition duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {label}
                </p>
                <Icon className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-2 font-display text-3xl font-semibold">
                {stats.isLoading ? "—" : value}
              </p>
              {note && (
                <p className="mt-1 text-xs text-muted-foreground">{stats.isLoading ? "—" : note}</p>
              )}
              <p className="mt-2 text-xs font-semibold text-primary">View roster →</p>
            </button>
          ))}
        </div>
        {stats.isError && (
          <p className="mt-3 text-sm text-destructive">
            Could not load attendee totals: {(stats.error as Error).message}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email, code..."
              aria-label="Search by name, email, or ticket code"
              className="pl-9"
            />
          </div>
          <div className="relative">
            <select
              value={eventFilter}
              onChange={(event) => setEventFilter(event.target.value)}
              aria-label="Filter attendees by event"
              className="h-10 w-full appearance-none rounded-lg border border-input bg-background py-2 pl-3 pr-9 text-sm sm:min-w-52"
            >
              <option value="">All Events ({events.data?.length ?? 0})</option>
              {events.data?.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
          <div
            role="tablist"
            aria-label="Filter attendees"
            className="flex overflow-x-auto rounded-lg border border-border bg-secondary/50 p-1"
          >
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.value}
                onClick={() => setStatusFilter(tab.value)}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition ${statusFilter === tab.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {roster.isError && (
          <p className="mt-4 text-sm text-destructive">
            Could not load attendees: {(roster.error as Error).message}
          </p>
        )}
        <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[1050px] table-fixed text-left text-sm">
            <thead className="bg-secondary/50 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(event) => toggleAllVisible(event.target.checked)}
                    aria-label="Select all visible attendees"
                  />
                </th>
                <th className="w-[22%] px-3 py-3">Guest</th>
                <th className="w-[21%] px-3 py-3">Event</th>
                <th className="w-[13%] px-3 py-3">Type / Price</th>
                <th className="w-[14%] px-3 py-3">Ticket Code</th>
                <th className="w-[12%] px-3 py-3">Status</th>
                <th className="w-[12%] px-3 py-3">Check-in</th>
                <th className="w-16 px-3 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((ticket) => {
                const rowChecked = selected.includes(ticket.id);
                console.log("Row", ticket.id, "checked:", rowChecked);
                const totalAdmits = ticket.quantity * ticket.admits_per_ticket;
                const admitted = ticket.status === "used" ? totalAdmits : 0;
                const statusLabel =
                  ticket.status === "used"
                    ? "Checked in"
                    : ticket.status === "cancelled"
                      ? "Cancelled"
                      : ticket.payment_status === "pending"
                        ? "Pending"
                        : "Confirmed";
                const statusClass =
                  ticket.status === "cancelled"
                    ? "bg-destructive/10 text-destructive"
                    : ticket.status === "used"
                      ? "bg-primary/10 text-primary"
                      : ticket.payment_status === "pending"
                        ? "bg-secondary text-muted-foreground"
                        : "bg-success/10 text-success";
                return (
                  <tr
                    key={ticket.id}
                    tabIndex={0}
                    aria-label={`View ticket details for ${ticket.buyer_name}`}
                    onClick={() => setDetailTicket(ticket)}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        setDetailTicket(ticket);
                      }
                    }}
                    className="cursor-pointer hover:bg-secondary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <td className="px-3 py-3 align-top">
                      <input
                        type="checkbox"
                        checked={rowChecked}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          setSelected((current) => {
                            if (event.target.checked) return [...current, ticket.id];
                            else return current.filter((id) => id !== ticket.id);
                          })
                        }
                        aria-label={`Select ${ticket.buyer_name}`}
                      />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <p className="font-medium">{ticket.buyer_name}</p>
                      <p className="text-xs text-muted-foreground">{ticket.buyer_email}</p>
                      {ticket.buyer_phone && (
                        <p className="text-xs text-muted-foreground">{ticket.buyer_phone}</p>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <p className="font-medium">{ticket.event_title}</p>
                      <p className="text-xs text-muted-foreground">
                        {ticket.event_starts_at
                          ? new Date(ticket.event_starts_at).toLocaleString()
                          : "Date TBC"}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <p>{ticket.ticket_tier_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {ticket.payment_status === "free" || ticket.ticket_price === 0
                          ? "Free"
                          : `GHS ${ticket.ticket_price.toFixed(2)}`}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex items-center gap-1">
                        <code className="break-all rounded bg-secondary px-1.5 py-1 text-[11px]">
                          {ticket.ticket_code}
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 shrink-0"
                          onClick={(event) => {
                            event.stopPropagation();
                            void copyTicketCode(ticket);
                          }}
                          aria-label={`Copy ticket code ${ticket.ticket_code}`}
                        >
                          {copiedId === ticket.id ? <Check /> : <Copy />}
                        </Button>
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top text-xs text-muted-foreground">
                      {admitted}/{totalAdmits} admitted
                    </td>
                    <td className="px-3 py-3 text-right align-top">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8"
                        onClick={(event) => {
                          event.stopPropagation();
                          downloadPdf(ticket);
                        }}
                        aria-label={`Download ticket PDF for ${ticket.buyer_name}`}
                      >
                        <Download />
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {!roster.isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted-foreground">
                    {search || eventFilter || statusFilter !== "all"
                      ? "No attendees match these filters."
                      : "No tickets have been registered yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Dialog
          open={!!detailTicket}
          onOpenChange={(open) => {
            if (!open) setDetailTicket(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            {detailTicket &&
              (() => {
                const totalAdmits = detailTicket.quantity * detailTicket.admits_per_ticket;
                const statusLabel =
                  detailTicket.status === "used"
                    ? "Checked in"
                    : detailTicket.status === "cancelled"
                      ? "Cancelled"
                      : detailTicket.payment_status === "pending"
                        ? "Pending"
                        : "Confirmed";
                const statusClass =
                  detailTicket.status === "cancelled"
                    ? "bg-destructive/10 text-destructive"
                    : detailTicket.status === "used"
                      ? "bg-primary/10 text-primary"
                      : detailTicket.payment_status === "pending"
                        ? "bg-secondary text-muted-foreground"
                        : "bg-success/10 text-success";
                return (
                  <>
                    <DialogHeader>
                      <DialogTitle>Attendee details</DialogTitle>
                      <DialogDescription>
                        Ticket information for {detailTicket.buyer_name}.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 sm:grid-cols-[1fr_auto]">
                      <dl className="grid content-start gap-4 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Buyer
                          </dt>
                          <dd className="mt-1 font-medium">{detailTicket.buyer_name}</dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Email
                          </dt>
                          <dd className="mt-1 break-all font-medium">{detailTicket.buyer_email}</dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Phone
                          </dt>
                          <dd className="mt-1 font-medium">
                            {detailTicket.buyer_phone || "Not provided"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Event
                          </dt>
                          <dd className="mt-1 font-medium">{detailTicket.event_title}</dd>
                          <dd className="mt-1 text-muted-foreground">
                            {detailTicket.event_starts_at
                              ? new Date(detailTicket.event_starts_at).toLocaleString()
                              : "Date TBC"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Ticket tier
                          </dt>
                          <dd className="mt-1 font-medium">{detailTicket.ticket_tier_name}</dd>
                          <dd className="mt-1 text-muted-foreground">
                            {detailTicket.payment_status === "free" ||
                            detailTicket.ticket_price === 0
                              ? "Free"
                              : `GHS ${detailTicket.ticket_price.toFixed(2)}`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Status
                          </dt>
                          <dd className="mt-1">
                            <span
                              className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusClass}`}
                            >
                              {statusLabel}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Check-in progress
                          </dt>
                          <dd className="mt-1 font-medium">
                            {detailTicket.check_in_count}/{totalAdmits} admitted
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs font-semibold uppercase text-muted-foreground">
                            Ticket code
                          </dt>
                          <dd className="mt-1 break-all font-mono font-medium">
                            {detailTicket.ticket_code}
                          </dd>
                        </div>
                      </dl>
                      <div className="flex flex-col items-center gap-2">
                        <TicketQrCode
                          ticketCode={detailTicket.ticket_code}
                          width={180}
                          className="rounded-md bg-white p-2"
                        />
                        <span className="text-xs text-muted-foreground">Scan ticket code</span>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" onClick={() => downloadPdf(detailTicket)}>
                        <Download />
                        Download PDF
                      </Button>
                    </DialogFooter>
                  </>
                );
              })()}
          </DialogContent>
        </Dialog>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void exportCsv()}
              disabled={roster.isLoading || events.isLoading}
            >
              <FileDown />
              Export CSV
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log("CLEAR CLICKED, current selected:", selected);
                setSelected((prev) => {
                  console.log("setSelected called, prev:", prev, "new: []");
                  return [];
                });
              }}
              disabled={selected.length === 0}
            >
              Clear selected ({selected.length})
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Showing {rows.length} attendee records
            {roster.hasNextPage ? "" : " · All results loaded"}
          </p>
          {roster.hasNextPage && (
            <Button
              variant="outline"
              onClick={() => void roster.fetchNextPage()}
              disabled={roster.isFetchingNextPage}
            >
              {roster.isFetchingNextPage ? "Loading..." : "Load more"}
            </Button>
          )}
        </div>
      </DashboardContent>
    </>
  );
}
