ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS check_in_count integer NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE public.tickets ADD CONSTRAINT tickets_check_in_count_non_negative CHECK (check_in_count >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.check_in_ticket(p_ticket_code text, p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  ev public.events%ROWTYPE;
  t public.tickets%ROWTYPE;
  total_admits integer;
  new_count integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO ev FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event not found'; END IF;
  IF NOT (public.is_org_member(uid, ev.organization_id) OR public.has_role(uid, 'platform_admin')) THEN
    RAISE EXCEPTION 'You are not a member of this organization';
  END IF;

  SELECT * INTO t FROM public.tickets
  WHERE ticket_code = upper(trim(p_ticket_code)) AND event_id = p_event_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'not_found'); END IF;
  IF t.status = 'cancelled' THEN RETURN jsonb_build_object('success', false, 'reason', 'cancelled'); END IF;
  IF t.payment_status = 'pending' THEN RETURN jsonb_build_object('success', false, 'reason', 'unpaid'); END IF;

  SELECT t.quantity * tt.admits_per_ticket INTO total_admits FROM public.ticket_tiers tt WHERE tt.id = t.ticket_tier_id;

  UPDATE public.tickets
  SET check_in_count = check_in_count + 1,
      status = CASE WHEN check_in_count + 1 >= total_admits THEN 'used'::registration_status ELSE status END
  WHERE id = t.id AND check_in_count < total_admits
  RETURNING check_in_count INTO new_count;

  IF new_count IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'fully_used', 'check_in_count', t.check_in_count, 'total_admits', total_admits);
  END IF;
  RETURN jsonb_build_object('success', true, 'check_in_count', new_count, 'total_admits', total_admits);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.check_in_ticket(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_ticket(text, uuid) TO authenticated;