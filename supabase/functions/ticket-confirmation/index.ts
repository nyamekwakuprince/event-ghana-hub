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
    if (!supabaseUrl || !serviceRoleKey) throw new Error("Missing Supabase service credentials.");
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: ticket, error } = await supabase
      .from("tickets")
      .select(
        "ticket_code, buyer_name, buyer_email, buyer_phone, quantity, status, payment_status, events(title, venue, starts_at, organizations(slug)), ticket_tiers!tickets_ticket_tier_id_fkey(name)",
      )
      .eq("ticket_code", ticketCode)
      .maybeSingle();
    if (error) throw error;
    if (!ticket)
      return Response.json({ error: "Ticket not found." }, { status: 404, headers: corsHeaders });
    const event = Array.isArray(ticket.events) ? ticket.events[0] : ticket.events;
    const tier = Array.isArray(ticket.ticket_tiers) ? ticket.ticket_tiers[0] : ticket.ticket_tiers;
    const organization = event
      ? Array.isArray(event.organizations)
        ? event.organizations[0]
        : event.organizations
      : null;
    if (!event || !tier || !organization?.slug)
      throw new Error("Ticket event, organization, or tier details are missing.");
    if (ticket.payment_status !== "free" && ticket.payment_status !== "paid") {
      return Response.json(
        {
          ticket: null,
          organizationSlug: organization.slug,
          message: "Payment has not been confirmed for this ticket.",
        },
        { headers: corsHeaders },
      );
    }
    return Response.json(
      {
        organizationSlug: organization.slug,
        ticket: {
          ticketCode: ticket.ticket_code,
          buyerName: ticket.buyer_name,
          buyerEmail: ticket.buyer_email,
          buyerPhone: ticket.buyer_phone,
          quantity: ticket.quantity,
          status: ticket.status,
          paymentStatus: ticket.payment_status,
          eventTitle: event.title,
          venue: event.venue,
          startsAt: event.starts_at,
          organizationSlug: organization.slug,
          ticketTierName: tier.name,
        },
      },
      { headers: corsHeaders },
    );
  } catch (error) {
    console.error("[ticket-confirmation] Request failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to load ticket." },
      { status: 400, headers: corsHeaders },
    );
  }
});
