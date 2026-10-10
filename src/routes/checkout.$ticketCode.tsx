import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getTicketOrganizationSlug } from "@/lib/ticket-organization";

export const Route = createFileRoute("/checkout/$ticketCode")({ component: CheckoutPage });

function CheckoutPage() {
  const { ticketCode } = Route.useParams();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);
  const [organizationSlug, setOrganizationSlug] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getTicketOrganizationSlug(ticketCode)
      .then((slug) => {
        if (active) setOrganizationSlug(slug);
      })
      .catch((cause: unknown) => {
        if (active) {
          console.error("[checkout] Could not load the organizer home page", cause);
        }
      });
    return () => {
      active = false;
    };
  }, [ticketCode]);

  useEffect(() => {
    let active = true;
    setInitializing(true);
    setError(null);
    supabase.functions
      .invoke<{ authorizationUrl: string }>("initialize-payment", { body: { ticketCode } })
      .then(({ data, error: invokeError }) => {
        if (!active) return;
        if (invokeError) throw invokeError;
        if (!data?.authorizationUrl) throw new Error("Paystack did not return a checkout link.");
        window.location.assign(data.authorizationUrl);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Unable to start checkout.");
        setInitializing(false);
      });
    return () => {
      active = false;
    };
  }, [ticketCode, attempt]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <div className="surface-card p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Checkout</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-primary">
          {error ? "Checkout could not start" : "Preparing secure checkout"}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {error ?? "Connecting you to Paystack. Please do not close this page."}
        </p>
        <div className="mt-6 rounded-lg border border-border bg-secondary/30 p-4 text-left text-sm">
          <p className="font-medium text-primary">Ticket reference</p>
          <p className="mt-1 font-mono text-base">{ticketCode}</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {error && (
            <Button onClick={() => setAttempt((value) => value + 1)} disabled={initializing}>
              Try checkout again
            </Button>
          )}
          {organizationSlug && (
            <Button variant="outline" asChild>
              <Link to="/o/$slug" params={{ slug: organizationSlug }}>
                Return to organizer
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
