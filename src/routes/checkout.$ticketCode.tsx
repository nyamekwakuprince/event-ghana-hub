import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/checkout/$ticketCode")({ component: CheckoutPlaceholderPage });

function CheckoutPlaceholderPage() {
  const { ticketCode } = Route.useParams();

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <div className="surface-card p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Checkout</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-primary">Payment coming in Phase 6</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Your registration is reserved and the ticket has been created with payment status pending. Real Paystack checkout will be wired in the next phase.
        </p>
        <div className="mt-6 rounded-lg border border-border bg-secondary/30 p-4 text-left text-sm">
          <p className="font-medium text-primary">Ticket reference</p>
          <p className="mt-1 font-mono text-base">{ticketCode}</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/tickets/$ticketCode" params={{ ticketCode }} className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            View ticket
          </Link>
        </div>
      </div>
    </div>
  );
}
