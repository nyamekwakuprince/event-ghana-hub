CREATE OR REPLACE FUNCTION public.register_for_event(p_event_id uuid, p_ticket_tier_id uuid, p_buyer_name text, p_buyer_email text, p_buyer_phone text DEFAULT NULL::text, p_quantity integer DEFAULT 1, p_payment_status ticket_payment_status DEFAULT NULL::ticket_payment_status)
 RETURNS SETOF tickets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  ev public.events%ROWTYPE;
  tier public.ticket_tiers%ROWTYPE;
  email text := lower(trim(coalesce(p_buyer_email, '')));
  nm text := trim(coalesce(p_buyer_name, ''));
  cap integer;
  v_code text;
  pay public.ticket_payment_status;
BEGIN
  IF nm = '' OR length(nm) > 120 THEN RAISE EXCEPTION 'Please enter your name'; END IF;
  IF email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(email) > 255 THEN
    RAISE EXCEPTION 'Please enter a valid email';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10 THEN
    RAISE EXCEPTION 'Quantity must be between 1 and 10';
  END IF;

  SELECT * INTO ev FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR ev.status <> 'published' OR ev.deleted_at IS NOT NULL
    OR NOT public.is_org_public(ev.organization_id) THEN
    RAISE EXCEPTION 'Event is not available for registration';
  END IF;
  IF now() >= ev.sale_cutoff_at THEN
    RAISE EXCEPTION 'Ticket sales have ended for this event';
  END IF;

  SELECT * INTO tier FROM public.ticket_tiers WHERE id = p_ticket_tier_id FOR UPDATE;
  IF NOT FOUND OR tier.event_id <> ev.id THEN
    RAISE EXCEPTION 'Ticket type does not belong to this event';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.tickets t
    WHERE t.event_id = ev.id AND lower(t.buyer_email) = email AND t.status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'This email is already registered for this event';
  END IF;

  cap := coalesce(tier.capacity, tier.quantity);
  IF tier.quantity_sold + p_quantity > cap THEN
    RAISE EXCEPTION 'Not enough tickets left';
  END IF;
  UPDATE public.ticket_tiers SET quantity_sold = quantity_sold + p_quantity WHERE id = tier.id;

  pay := CASE WHEN tier.price <= 0 THEN 'free'::public.ticket_payment_status ELSE 'pending' END;
  LOOP
    v_code := 'EH-' || upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets t WHERE t.ticket_code = v_code);
  END LOOP;

  RETURN QUERY
  INSERT INTO public.tickets (
    event_id, ticket_tier_id, buyer_name, buyer_email, buyer_phone,
    quantity, ticket_code, payment_status, status
  )
  VALUES (
    ev.id, tier.id, nm, email, nullif(trim(coalesce(p_buyer_phone, '')), ''),
    p_quantity, v_code, pay, 'valid'
  )
  RETURNING *;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'This email is already registered for this event';
END;
$function$;