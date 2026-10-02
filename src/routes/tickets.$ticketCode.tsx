import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { downloadTicketPdf, type TicketPdfData } from "@/lib/ticket-pdf";

export const Route = createFileRoute("/tickets/$ticketCode")({
  beforeLoad: ({ params }) => {
    if (params.ticketCode.toLowerCase() === "lookup") throw notFound();
  },
  component: TicketConfirmationPage,
});

type TicketDetails = TicketPdfData;

function TicketConfirmationPage() {
  const { ticketCode } = Route.useParams();
  const [ticket, setTicket] = useState<TicketDetails | null>(null);
  const [qr, setQr] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    function loadTicket() {
      try {
        const stored = sessionStorage.getItem("eventhub_last_ticket");
        const found = stored ? (JSON.parse(stored) as TicketDetails) : null;
        const matchingTicket = found?.ticketCode === ticketCode ? found : null;
        setTicket(matchingTicket);
        if (matchingTicket) {
          void import("qrcode")
            .then(({ default: QRCode }) =>
              QRCode.toDataURL(matchingTicket.ticketCode, { width: 300, margin: 1 }),
            )
            .then(setQr)
            .catch((error: unknown) => {
              console.error("[ticket] QR code generation failed", error);
              toast.error("Could not generate the ticket QR code. Please try downloading the ticket PDF.");
            });
        }
      } catch {
        setTicket(null);
      } finally {
        setLoading(false);
      }
    }

    loadTicket();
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
    return <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-muted-foreground">Loading your ticket...</div>;
  }

  if (!ticket) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="surface-card p-8">
          <h1 className="font-display text-3xl font-semibold text-primary">Ticket not found</h1>
          <p className="mt-3 text-muted-foreground">This ticket code is invalid or has expired.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <div className="surface-card overflow-hidden">
        <div className="border-b border-border bg-secondary/40 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Registration confirmed</p>
          <h1 className="mt-3 font-display text-3xl font-semibold text-primary">You’re in!</h1>
        </div>
        <div className="grid gap-8 p-6 md:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Event</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-primary">{ticket.eventTitle}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{ticket.startsAt ? new Date(ticket.startsAt).toLocaleString() : "Date TBC"}</p>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Buyer</dt><dd className="font-medium">{ticket.buyerName}</dd></div>
              <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium">{ticket.buyerEmail}</dd></div>
              {ticket.buyerPhone && <div><dt className="text-muted-foreground">Phone</dt><dd className="font-medium">{ticket.buyerPhone}</dd></div>}
              <div><dt className="text-muted-foreground">Tier</dt><dd className="font-medium">{ticket.ticketTierName}</dd></div>
              <div><dt className="text-muted-foreground">Quantity</dt><dd className="font-medium">{ticket.quantity}</dd></div>
              <div><dt className="text-muted-foreground">Venue</dt><dd className="font-medium">{ticket.venue || "Venue TBC"}</dd></div>
              <div><dt className="text-muted-foreground">Payment</dt><dd className="font-medium">{ticket.paymentStatus}</dd></div>
              <div><dt className="text-muted-foreground">Status</dt><dd className="font-medium">{ticket.status}</dd></div>
            </dl>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-4">
            {qr && <img src={qr} alt="Ticket QR code" className="h-40 w-40 rounded-md bg-white p-2" />}
            <div className="mt-4 text-center">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Ticket code</p>
              <p className="mt-1 font-mono text-lg font-semibold text-primary">{ticket.ticketCode}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-border bg-secondary/20 p-6">
          <Button onClick={() => void handleDownload()} disabled={downloading}>
            {downloading ? "Preparing PDF..." : "Download ticket (PDF)"}
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
