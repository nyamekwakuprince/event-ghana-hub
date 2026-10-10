import { supabase } from "@/integrations/supabase/client";

type TicketOrganizationResponse = {
  organizationSlug?: string;
  ticket?: { organizationSlug: string } | null;
};

export async function getTicketOrganizationSlug(ticketCode: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke<TicketOrganizationResponse>(
    "ticket-confirmation",
    { body: { ticketCode } },
  );
  if (error) throw error;
  return data?.organizationSlug ?? data?.ticket?.organizationSlug ?? null;
}
