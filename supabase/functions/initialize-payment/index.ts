import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  try {
    const { ticketCode } = await request.json();
    if (typeof ticketCode !== "string" || !/^[A-Za-z0-9-]{6,40}$/.test(ticketCode)) {
      return Response.json(
        { error: "A valid ticket code is required." },
        { status: 400, headers: corsHeaders },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
    const appBaseUrl = Deno.env.get("APP_BASE_URL");
    if (!supabaseUrl || !serviceRoleKey || !paystackSecret || !appBaseUrl) {
      throw new Error(
        "Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PAYSTACK_SECRET_KEY, or APP_BASE_URL.",
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: rows, error: orderError } = await supabase.rpc("create_paystack_order", {
      p_ticket_code: ticketCode,
    });
    if (orderError) throw orderError;
    const order = Array.isArray(rows) ? rows[0] : rows;
    if (!order) throw new Error("No payment order was returned.");

    const callbackUrl = new URL("/payment/verify", appBaseUrl);
    callbackUrl.searchParams.set("ticketCode", ticketCode);
    let response: Response;
    try {
      response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${paystackSecret}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: order.buyer_email,
          amount: order.amount_subunits,
          currency: "GHS",
          reference: order.reference,
          subaccount: order.subaccount_code,
          transaction_charge: order.fee_subunits,
          bearer: "account",
          callback_url: callbackUrl.toString(),
          metadata: { ticket_code: ticketCode, order_id: order.order_id },
        }),
      });
    } catch (error) {
      console.error("[initialize-payment] Paystack API request failed", {
        reference: order.reference,
        error,
      });
      throw error;
    }
    let result: {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string };
    };
    try {
      result = await response.json();
    } catch (error) {
      console.error("[initialize-payment] Paystack returned an unreadable response", {
        reference: order.reference,
        httpStatus: response.status,
        error,
      });
      throw new Error("Paystack returned an invalid checkout response.");
    }
    if (
      !response.ok ||
      result.status !== true ||
      typeof result.data?.authorization_url !== "string"
    ) {
      console.error("[initialize-payment] Paystack returned an error response", {
        reference: order.reference,
        httpStatus: response.status,
        paystackStatus: result.status,
        message: result.message,
      });
      throw new Error(
        typeof result.message === "string"
          ? result.message
          : "Paystack could not initialize this payment.",
      );
    }

    return Response.json(
      { authorizationUrl: result.data.authorization_url },
      { headers: corsHeaders },
    );
  } catch (error) {
    console.error("[initialize-payment] Request failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to initialize payment." },
      { status: 400, headers: corsHeaders },
    );
  }
});
