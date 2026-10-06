CREATE OR REPLACE FUNCTION public.event_sales_cutoff(p_starts_at timestamptz)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public
AS $$
  SELECT (
    (((p_starts_at AT TIME ZONE 'Africa/Accra')::date + 1)::timestamp + interval '12 hours')
    AT TIME ZONE 'Africa/Accra'
  )
$$;

CREATE OR REPLACE FUNCTION public.event_schedule_change_deadline(p_original_date date)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public
AS $$
  SELECT (((p_original_date + 5)::timestamp + interval '12 hours')
    AT TIME ZONE 'Africa/Accra')
$$;

ALTER TABLE public.events
  ADD COLUMN original_scheduled_date date,
  ADD COLUMN sale_cutoff_at timestamptz
    GENERATED ALWAYS AS (public.event_sales_cutoff(starts_at)) STORED;

UPDATE public.events
SET original_scheduled_date = (starts_at AT TIME ZONE 'Africa/Accra')::date;

ALTER TABLE public.events
  ALTER COLUMN original_scheduled_date SET NOT NULL;

CREATE INDEX events_organization_sale_cutoff_idx
  ON public.events (organization_id, sale_cutoff_at);

CREATE OR REPLACE FUNCTION public.enforce_event_schedule_deadline()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.original_scheduled_date := (NEW.starts_at AT TIME ZONE 'Africa/Accra')::date;
    RETURN NEW;
  END IF;

  IF NEW.original_scheduled_date IS DISTINCT FROM OLD.original_scheduled_date THEN
    RAISE EXCEPTION 'The original scheduled date cannot be changed';
  END IF;

  IF (
    NEW.starts_at IS DISTINCT FROM OLD.starts_at
    OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
  ) AND now() >= public.event_schedule_change_deadline(OLD.original_scheduled_date) THEN
    RAISE EXCEPTION 'The event schedule can no longer be changed';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_event_schedule_deadline
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.enforce_event_schedule_deadline();

ALTER TABLE public.ticket_tiers
  DROP CONSTRAINT IF EXISTS ticket_sales_dates_valid;
COMMENT ON COLUMN public.ticket_tiers.sales_start IS 'DEPRECATED: replaced by events.sale_cutoff_at';
COMMENT ON COLUMN public.ticket_tiers.sales_end IS 'DEPRECATED: replaced by events.sale_cutoff_at';

CREATE OR REPLACE FUNCTION public.register_for_event(
  p_event_id uuid,
  p_ticket_tier_id uuid,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text DEFAULT NULL,
  p_quantity integer DEFAULT 1,
  p_payment_status public.ticket_payment_status DEFAULT NULL
)
RETURNS SETOF public.tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ev public.events%ROWTYPE;
  tier public.ticket_tiers%ROWTYPE;
  email text := lower(trim(coalesce(p_buyer_email, '')));
  nm text := trim(coalesce(p_buyer_name, ''));
  cap integer;
  code text;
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

  SELECT * INTO tier
  FROM public.ticket_tiers
  WHERE id = p_ticket_tier_id
  FOR UPDATE;
  IF NOT FOUND OR tier.event_id <> ev.id THEN
    RAISE EXCEPTION 'Ticket type does not belong to this event';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.tickets
    WHERE event_id = ev.id
      AND lower(buyer_email) = email
      AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'This email is already registered for this event';
  END IF;

  cap := coalesce(tier.capacity, tier.quantity);
  IF tier.quantity_sold + p_quantity > cap THEN
    RAISE EXCEPTION 'Not enough tickets left';
  END IF;
  UPDATE public.ticket_tiers
  SET quantity_sold = quantity_sold + p_quantity
  WHERE id = tier.id;

  pay := CASE WHEN tier.price <= 0 THEN 'free'::public.ticket_payment_status ELSE 'pending' END;
  LOOP
    code := 'EH-' || upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets WHERE ticket_code = code);
  END LOOP;

  RETURN QUERY
  INSERT INTO public.tickets (
    event_id, ticket_tier_id, buyer_name, buyer_email, buyer_phone,
    quantity, ticket_code, payment_status, status
  )
  VALUES (
    ev.id, tier.id, nm, email, nullif(trim(coalesce(p_buyer_phone, '')), ''),
    p_quantity, code, pay, 'valid'
  )
  RETURNING *;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'This email is already registered for this event';
END;
$$;

CREATE OR REPLACE FUNCTION public.create_paystack_order(p_ticket_code text)
RETURNS TABLE (
  order_id uuid,
  reference text,
  amount_subunits integer,
  fee_subunits integer,
  buyer_email text,
  subaccount_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_event public.events%ROWTYPE;
  v_tier public.ticket_tiers%ROWTYPE;
  v_org public.organizations%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_fee numeric(12,2);
  v_total numeric(12,2);
  v_reference text;
BEGIN
  SELECT * INTO v_ticket
  FROM public.tickets
  WHERE lower(ticket_code) = lower(trim(p_ticket_code))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ticket was not found'; END IF;
  IF v_ticket.payment_status = 'paid' THEN RAISE EXCEPTION 'This ticket is already paid'; END IF;
  IF v_ticket.payment_status <> 'pending' OR v_ticket.status <> 'valid' THEN
    RAISE EXCEPTION 'This ticket is not eligible for payment';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = v_ticket.event_id;
  SELECT * INTO v_tier FROM public.ticket_tiers WHERE id = v_ticket.ticket_tier_id;
  SELECT * INTO v_org FROM public.organizations WHERE id = v_event.organization_id;
  IF v_event.status <> 'published' OR v_event.deleted_at IS NOT NULL OR v_org.status <> 'active' THEN
    RAISE EXCEPTION 'This event is not available for payment';
  END IF;
  IF now() >= v_event.sale_cutoff_at THEN
    RAISE EXCEPTION 'Ticket sales have ended for this event';
  END IF;
  IF v_tier.price <= 0 THEN RAISE EXCEPTION 'This ticket does not require payment'; END IF;
  IF v_org.paystack_subaccount_code IS NULL OR btrim(v_org.paystack_subaccount_code) = '' THEN
    RAISE EXCEPTION 'Payments are not configured for this organization yet';
  END IF;

  IF v_ticket.order_id IS NOT NULL THEN
    SELECT * INTO v_order FROM public.orders WHERE id = v_ticket.order_id FOR UPDATE;
    IF v_order.status = 'pending' AND v_order.expires_at > now() AND v_order.paystack_reference IS NOT NULL THEN
      SELECT v_order.total_amount - COALESCE(sum(quantity * unit_price), 0)
      INTO v_fee
      FROM public.order_items
      WHERE order_items.order_id = v_order.id;
      RETURN QUERY SELECT v_order.id, v_order.paystack_reference,
        (v_order.total_amount * 100)::integer, (v_fee * 100)::integer,
        v_ticket.buyer_email, v_org.paystack_subaccount_code;
      RETURN;
    END IF;
    IF v_order.status = 'pending' THEN
      UPDATE public.orders SET status = 'expired', updated_at = now() WHERE id = v_order.id;
    END IF;
  END IF;

  v_fee := round(v_tier.price * v_ticket.quantity * v_org.platform_fee_percent / 100, 2);
  v_total := round(v_tier.price * v_ticket.quantity + v_fee, 2);
  v_reference := 'eh_' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.orders (
    organization_id, event_id, customer_email, total_amount, status, paystack_reference
  ) VALUES (
    v_org.id, v_event.id, v_ticket.buyer_email, v_total, 'pending', v_reference
  ) RETURNING * INTO v_order;

  INSERT INTO public.order_items (order_id, tier_id, quantity, unit_price)
  VALUES (v_order.id, v_tier.id, v_ticket.quantity, v_tier.price);

  UPDATE public.tickets SET order_id = v_order.id WHERE id = v_ticket.id;

  RETURN QUERY SELECT v_order.id, v_reference, (v_total * 100)::integer,
    (v_fee * 100)::integer, v_ticket.buyer_email, v_org.paystack_subaccount_code;
END;
$$;

REVOKE ALL ON FUNCTION public.create_paystack_order(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_paystack_order(text) TO service_role;
