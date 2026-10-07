CREATE OR REPLACE FUNCTION public.expire_pending_orders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  expired_count integer;
  rec record;
BEGIN
  UPDATE public.orders
  SET status = 'expired', updated_at = now()
  WHERE status = 'pending' AND expires_at <= now();
  GET DIAGNOSTICS expired_count = ROW_COUNT;

  -- Release capacity held by unpaid PAID-tier tickets whose checkout is over:
  -- linked order expired/failed/cancelled, or no checkout started within 30 minutes.
  -- Free tickets (payment_status 'free') and paid tickets are never touched.
  FOR rec IN
    SELECT t.id, t.ticket_tier_id, t.quantity
    FROM public.tickets t
    LEFT JOIN public.orders o ON o.id = t.order_id
    WHERE t.payment_status = 'pending'
      AND t.status = 'valid'
      AND (
        (t.order_id IS NOT NULL AND o.status IN ('expired','failed','cancelled'))
        OR (t.order_id IS NULL AND t.created_at <= now() - interval '30 minutes')
      )
    FOR UPDATE OF t SKIP LOCKED
  LOOP
    UPDATE public.tickets SET status = 'cancelled' WHERE id = rec.id;
    UPDATE public.ticket_tiers
    SET quantity_sold = GREATEST(quantity_sold - rec.quantity, 0), updated_at = now()
    WHERE id = rec.ticket_tier_id;
  END LOOP;

  RETURN expired_count;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.expire_pending_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_pending_orders() TO service_role;