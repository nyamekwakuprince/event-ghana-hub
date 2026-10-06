import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifySignature(body: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
  );
  const expected = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index++)
    difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST")
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const signature = request.headers.get("x-paystack-signature");
  if (!secret || !signature) {
    console.error("[paystack-webhook] Missing secret or signature header.");
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.text();
  if (!(await verifySignature(body, signature, secret))) {
    console.error("[paystack-webhook] Invalid signature.");
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const payload = JSON.parse(body);
    if (payload.event !== "charge.success") return Response.json({ received: true });
    const reference = payload.data?.reference;
    const amount = payload.data?.amount;
    if (
      typeof reference !== "string" ||
      !Number.isInteger(amount) ||
      payload.data?.currency !== "GHS"
    ) {
      console.error(
        "[paystack-webhook] Successful charge payload has invalid reference, amount, or currency.",
      );
      return Response.json({ error: "Invalid charge payload" }, { status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) throw new Error("Missing Supabase service credentials.");
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { error } = await supabase.rpc("complete_paystack_order", {
      p_reference: reference,
      p_amount_subunits: amount,
    });
    if (error) throw error;
    return Response.json({ received: true });
  } catch (error) {
    console.error("[paystack-webhook] Could not process verified event", error);
    return Response.json({ error: "Unable to process payment event" }, { status: 500 });
  }
});
