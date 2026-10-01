CREATE OR REPLACE FUNCTION public.delete_org_test_data(org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  deleted_order_items integer := 0;
  deleted_tickets integer := 0;
  deleted_orders integer := 0;
  tiers_reset integer := 0;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT (
    public.is_org_member(uid, org_id)
    OR public.has_role(uid, 'platform_admin')
  ) THEN
    RAISE EXCEPTION 'You are not a member of this organization';
  END IF;

  DELETE FROM public.order_items oi
  USING public.orders o
  WHERE oi.order_id = o.id AND o.organization_id = org_id;
  GET DIAGNOSTICS deleted_order_items = ROW_COUNT;

  DELETE FROM public.tickets t
  USING public.events e
  WHERE t.event_id = e.id AND e.organization_id = org_id;
  GET DIAGNOSTICS deleted_tickets = ROW_COUNT;

  DELETE FROM public.orders o
  WHERE o.organization_id = org_id;
  GET DIAGNOSTICS deleted_orders = ROW_COUNT;

  UPDATE public.ticket_tiers tt
  SET quantity_sold = 0
  FROM public.events e
  WHERE tt.event_id = e.id AND e.organization_id = org_id AND tt.quantity_sold <> 0;
  GET DIAGNOSTICS tiers_reset = ROW_COUNT;

  RETURN jsonb_build_object(
    'orders', deleted_orders,
    'order_items', deleted_order_items,
    'tickets', deleted_tickets,
    'tiers_reset', tiers_reset
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.delete_org_test_data(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.delete_org_test_data(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.delete_org_test_data(uuid) TO authenticated;