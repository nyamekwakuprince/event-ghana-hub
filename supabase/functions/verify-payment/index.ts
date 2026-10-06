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
    const { reference, ticketCode } = await request.json();
    if (typeof reference !== "string" || typeof ticketCode !== "string") {
      return Response.json(
        { error: "Payment reference and ticket code are required." },
        { status: 400, headers: corsHeaders },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!supabaseUrl || !serviceRoleKey || !paystackSecret)
      throw new Error("Missing payment verification credentials.");
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, total_amount, paystack_reference, tickets!inner(ticket_code, order_id)")
      .eq("paystack_reference", reference)
      .eq("tickets.ticket_code", ticketCode)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order)
      return Response.json(
        { error: "Payment does not match this ticket." },
        { status: 404, headers: corsHeaders },
      );

    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      },
    );
    const result = await response.json();
    if (!response.ok || result.status !== true) {
      console.error("[verify-payment] Paystack verification request failed", result);
      throw new Error("Could not verify the payment with Paystack. Please try again.");
    }
    if (result.data?.status !== "success") {
      return Response.json(
        {
          status: "failed",
          message: "Payment was not completed. You can return to checkout and try again.",
        },
        { headers: corsHeaders },
      );
    }
    if (
      result.data.reference !== reference ||
      result.data.currency !== "GHS" ||
      result.data.amount !== Math.round(Number(order.total_amount) * 100)
    ) {
      console.error("[verify-payment] Verified transaction does not match expected order", {
        reference,
      });
      return Response.json(
        { error: "The verified payment does not match this order." },
        { status: 409, headers: corsHeaders },
      );
    }

    const { error: completionError } = await supabase.rpc("complete_paystack_order", {
      p_reference: reference,
      p_amount_subunits: result.data.amount,
    });
    if (completionError) throw completionError;
    return Response.json({ status: "paid", ticketCode }, { headers: corsHeaders });
  } catch (error) {
    console.error("[verify-payment] Verification failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to verify payment." },
      { status: 400, headers: corsHeaders },
    );
  }
});
