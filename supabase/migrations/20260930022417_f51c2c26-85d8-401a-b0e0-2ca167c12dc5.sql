CREATE OR REPLACE FUNCTION public.decline_invite(_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  inv public.invites%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM public.invites WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invite not found'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'Invite already used'; END IF;
  IF inv.expires_at <= now() THEN RAISE EXCEPTION 'Invite expired'; END IF;

  UPDATE public.invites SET used_at = now() WHERE id = inv.id;
  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.decline_invite(text) TO anon;
GRANT EXECUTE ON FUNCTION public.decline_invite(text) TO authenticated;