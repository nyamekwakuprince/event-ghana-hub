REVOKE EXECUTE ON FUNCTION public.lookup_ticket(text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.lookup_ticket(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_ticket_confirmation(_ticket_code text)
RETURNS TABLE(ticket_code text, buyer_name text, buyer_email text, buyer_phone text, quantity integer, status registration_status, payment_status ticket_payment_status, event_title text, event_venue text, event_starts_at timestamptz, event_ends_at timestamptz, ticket_tier_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT t.ticket_code, t.buyer_name, t.buyer_email, t.buyer_phone, t.quantity, t.status, t.payment_status,
         e.title, e.venue, e.starts_at, e.ends_at, tt.name
  FROM public.tickets t JOIN public.events e ON e.id = t.event_id JOIN public.ticket_tiers tt ON tt.id = t.ticket_tier_id
  WHERE t.ticket_code = upper(trim(_ticket_code))
  LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.get_ticket_confirmation(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_ticket_confirmation(text) TO anon, authenticated;