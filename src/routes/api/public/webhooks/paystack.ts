import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

// Paystack webhook receiver. Configure this URL in the Paystack dashboard:
//   https://<your-site>/api/public/webhooks/paystack
// Signature verification uses the Paystack secret key (HMAC SHA-512 of the raw body).
export const Route = createFileRoute("/api/public/webhooks/paystack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["PAYSTACK_SECRET_KEY"];
        if (!secret) {
          console.error("[paystack-webhook] PAYSTACK_SECRET_KEY is not configured");
          return new Response("Not configured", { status: 500 });
        }

        const signature = request.headers.get("x-paystack-signature") ?? "";
        const body = await request.text();
        const expected = createHmac("sha512", secret).update(body).digest("hex");
        const sig = Buffer.from(signature);
        const exp = Buffer.from(expected);
        if (sig.length !== exp.length || !timingSafeEqual(sig, exp)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let event: { event?: string; data?: unknown };
        try {
          event = JSON.parse(body);
        } catch {
          return new Response("Invalid payload", { status: 400 });
        }

        // Stub: payment handling (marking orders paid, issuing tickets) is wired in a later phase.
        console.log("[paystack-webhook] received event", event.event);
        return new Response("ok");
      },
    },
  },
});
