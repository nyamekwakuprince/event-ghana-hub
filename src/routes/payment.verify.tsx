import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/payment/verify")({
  validateSearch: (search: Record<string, unknown>) => ({
    reference: typeof search["reference"] === "string" ? search["reference"] : "",
    ticketCode: typeof search["ticketCode"] === "string" ? search["ticketCode"] : "",
  }),
  component: PaymentVerificationPage,
});

function PaymentVerificationPage() {
  const { reference, ticketCode } = Route.useSearch();
  const navigate = useNavigate();
  const [message, setMessage] = useState("Confirming your payment with Paystack…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!reference || !ticketCode) {
      setMessage("The payment return link is incomplete. Please return to checkout and try again.");
      setFailed(true);
      return;
    }
    setFailed(false);
    setMessage("Confirming your payment with Paystack…");
    async function verifyPayment() {
      try {
        const existingTicket = await supabase.functions.invoke<{
          ticket?: { paymentStatus: string } | null;
        }>("ticket-confirmation", { body: { ticketCode } });
        if (!active) return;
        if (!existingTicket.error && existingTicket.data?.ticket?.paymentStatus === "paid") {
          setMessage("Payment confirmed. Opening your ticket…");
          void navigate({
            to: "/tickets/$ticketCode",
            params: { ticketCode },
            replace: true,
          });
          return;
        }
        if (existingTicket.error) {
          console.error(
            "[payment-verify] Could not check the existing ticket before verification",
            {
              ticketCode,
              error: existingTicket.error,
            },
          );
        }

        const { data, error } = await supabase.functions.invoke<{
          status: "paid" | "failed";
          message?: string;
          ticketCode?: string;
        }>("verify-payment", { body: { reference, ticketCode } });
        if (!active) return;
        if (error) throw error;
        if (data?.status === "paid" && data.ticketCode) {
          setMessage("Payment confirmed. Opening your ticket…");
          void navigate({
            to: "/tickets/$ticketCode",
            params: { ticketCode: data.ticketCode },
            replace: true,
          });
          return;
        }
        setMessage(
          data?.message ?? "Payment was not completed. You can return to checkout and try again.",
        );
        setFailed(true);
      } catch (cause: unknown) {
        if (!active) return;
        setMessage(
          cause instanceof Error
            ? cause.message
            : "We could not verify your payment. Please try again.",
        );
        setFailed(true);
      }
    }
    void verifyPayment();
    return () => {
      active = false;
    };
  }, [navigate, reference, ticketCode]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <div className="surface-card p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Payment verification
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-primary">
          {failed ? "Payment not confirmed" : "Almost there"}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">{message}</p>
        {failed && ticketCode && (
          <div className="mt-6">
            <Button asChild>
              <Link to="/checkout/$ticketCode" params={{ ticketCode }}>
                Return to checkout
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
