import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { TicketQrCode } from "@/components/ticket-qr-code";
import { supabase } from "@/integrations/supabase/client";
import { downloadTicketPdf, type TicketPdfData } from "@/lib/ticket-pdf";

export const Route = createFileRoute("/tickets/$ticketCode")({
  beforeLoad: ({ params }) => {
    if (params.ticketCode.toLowerCase() === "lookup") throw notFound();
  },
  component: TicketConfirmationPage,
});

type TicketDetails = TicketPdfData & { organizationSlug: string };

function TicketConfirmationPage() {
  const { ticketCode } = Route.useParams();
  const [ticket, setTicket] = useState<TicketDetails | null>(null);
  const [organizationSlug, setOrganizationSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.functions
      .invoke<{
        ticket: TicketDetails | null;
        organizationSlug?: string;
        message?: string;
      }>("ticket-confirmation", { body: { ticketCode } })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        if (!data) throw new Error("Ticket details were not returned.");
        setOrganizationSlug(data.organizationSlug ?? data.ticket?.organizationSlug ?? null);
        if (!data.ticket) {
          setLoadError(data.message ?? "Ticket details could not be loaded.");
          return;
        }
        setTicket(data.ticket);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : "Unable to load this ticket.");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [ticketCode]);

  async function handleDownload() {
    if (!ticket) return;
    setDownloading(true);
    try {
      await downloadTicketPdf(ticket);
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-muted-foreground">
        Loading your ticket...
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="surface-card p-8">
          <h1 className="font-display text-3xl font-semibold text-primary">Ticket unavailable</h1>
          <p className="mt-3 text-muted-foreground">
            {loadError ?? "Ticket details could not be loaded."}
          </p>
          {organizationSlug && (
            <Button className="mt-5" variant="outline" asChild>
              <Link to="/o/$slug" params={{ slug: organizationSlug }}>
                Back to organizer
              </Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <div className="surface-card overflow-hidden">
        <div className="border-b border-border bg-secondary/40 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Registration confirmed
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold text-primary">You’re in!</h1>
        </div>
        <div className="grid gap-8 p-6 md:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Event</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-primary">
                {ticket.eventTitle}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {ticket.startsAt ? new Date(ticket.startsAt).toLocaleString() : "Date TBC"}
              </p>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Buyer</dt>
                <dd className="font-medium">{ticket.buyerName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium">{ticket.buyerEmail}</dd>
              </div>
              {ticket.buyerPhone && (
                <div>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd className="font-medium">{ticket.buyerPhone}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted-foreground">Tier</dt>
                <dd className="font-medium">{ticket.ticketTierName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Quantity</dt>
                <dd className="font-medium">{ticket.quantity}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Venue</dt>
                <dd className="font-medium">{ticket.venue || "Venue TBC"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Payment</dt>
                <dd className="font-medium">{ticket.paymentStatus}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium">{ticket.status}</dd>
              </div>
            </dl>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-4">
            <TicketQrCode
              ticketCode={ticket.ticketCode}
              width={160}
              className="rounded-md bg-white p-2"
            />
            <div className="mt-4 text-center">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Ticket code
              </p>
              <p className="mt-1 font-mono text-lg font-semibold text-primary">
                {ticket.ticketCode}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-border bg-secondary/20 p-6">
          <Button onClick={() => void handleDownload()} disabled={downloading}>
            {downloading ? "Preparing PDF..." : "Download ticket (PDF)"}
          </Button>
          <Button variant="outline" asChild>
            <Link to="/o/$slug" params={{ slug: ticket.organizationSlug }}>
              Back to home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
