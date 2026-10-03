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

CREATE OR REPLACE FUNCTION public.complete_paystack_order(p_reference text, p_amount_subunits integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE paystack_reference = p_reference
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment reference was not found'; END IF;
  IF (v_order.total_amount * 100)::integer <> p_amount_subunits THEN
    RAISE EXCEPTION 'Paystack payment amount does not match the order';
  END IF;
  IF v_order.status = 'paid' THEN RETURN true; END IF;
  IF v_order.status <> 'pending' THEN RAISE EXCEPTION 'Order is not awaiting payment'; END IF;

  UPDATE public.orders SET status = 'paid', updated_at = now() WHERE id = v_order.id;
  UPDATE public.tickets
  SET payment_status = 'paid'
  WHERE order_id = v_order.id AND payment_status = 'pending' AND status = 'valid';
  IF NOT FOUND THEN RAISE EXCEPTION 'No pending ticket is linked to this order'; END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_paystack_order(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paystack_order(text, integer) TO service_role;
