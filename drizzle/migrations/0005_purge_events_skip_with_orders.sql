DROP FUNCTION public.purge_expired_deleted_events();

CREATE FUNCTION public.purge_expired_deleted_events()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer := 0;
  v_skipped uuid[] := '{}'::uuid[];
BEGIN
  -- Skip (do not delete) trashed events that still have orders attached;
  -- collect their ids so the skip is visible rather than silent.
  SELECT coalesce(array_agg(e.id), '{}'::uuid[])
  INTO v_skipped
  FROM public.events e
  WHERE e.deleted_at IS NOT NULL
    AND e.deleted_at < now() - interval '30 days'
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.event_id = e.id);

  DELETE FROM public.events e
  WHERE e.deleted_at IS NOT NULL
    AND e.deleted_at < now() - interval '30 days'
    AND NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.event_id = e.id);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF array_length(v_skipped, 1) IS NOT NULL THEN
    RAISE NOTICE 'purge_expired_deleted_events: skipped % event(s) with orders: %',
      array_length(v_skipped, 1), v_skipped;
  END IF;

  RETURN jsonb_build_object(
    'deleted', v_deleted,
    'skipped_with_orders', coalesce(array_length(v_skipped, 1), 0),
    'skipped_event_ids', to_jsonb(v_skipped)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.purge_expired_deleted_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_deleted_events() TO service_role;