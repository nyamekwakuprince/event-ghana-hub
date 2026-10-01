DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='registration_status') THEN
    CREATE TYPE public.registration_status AS ENUM ('valid','used','cancelled'); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='ticket_payment_status') THEN
    CREATE TYPE public.ticket_payment_status AS ENUM ('free','pending','paid'); END IF;
END $$;

-- keep legacy status column under a new name
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='status' AND udt_name='ticket_status') THEN
    ALTER TABLE public.tickets RENAME COLUMN status TO legacy_status;
  END IF;
END $$;

ALTER TABLE public.tickets
  ALTER COLUMN order_id DROP NOT NULL,
  ALTER COLUMN tier_id DROP NOT NULL,
  ALTER COLUMN code DROP NOT NULL,
  ALTER COLUMN legacy_status DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS ticket_tier_id uuid REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS buyer_name text,
  ADD COLUMN IF NOT EXISTS buyer_email text,
  ADD COLUMN IF NOT EXISTS buyer_phone text,
  ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS ticket_code text,
  ADD COLUMN IF NOT EXISTS payment_status public.ticket_payment_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS status public.registration_status NOT NULL DEFAULT 'valid';

-- backfill from legacy orders
UPDATE public.tickets t SET
  event_id = o.event_id,
  ticket_tier_id = t.tier_id,
  buyer_email = lower(o.customer_email),
  buyer_name = coalesce(t.buyer_name, split_part(o.customer_email,'@',1)),
  ticket_code = coalesce(t.ticket_code, t.code),
  payment_status = CASE WHEN o.status='paid' THEN 'paid'::public.ticket_payment_status ELSE 'pending' END,
  status = CASE WHEN t.legacy_status='void' THEN 'cancelled'::public.registration_status ELSE 'valid' END
FROM public.orders o WHERE o.id = t.order_id AND t.event_id IS NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tickets WHERE event_id IS NULL OR ticket_tier_id IS NULL OR buyer_email IS NULL OR ticket_code IS NULL) THEN
    ALTER TABLE public.tickets
      ALTER COLUMN event_id SET NOT NULL, ALTER COLUMN ticket_tier_id SET NOT NULL,
      ALTER COLUMN buyer_email SET NOT NULL, ALTER COLUMN buyer_name SET NOT NULL,
      ALTER COLUMN ticket_code SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tickets_quantity_positive') THEN
    ALTER TABLE public.tickets ADD CONSTRAINT tickets_quantity_positive CHECK (quantity >= 1);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_ticket_code_key ON public.tickets(ticket_code);
CREATE UNIQUE INDEX IF NOT EXISTS tickets_event_email_active_key ON public.tickets(event_id, lower(buyer_email)) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS tickets_event_id_idx ON public.tickets(event_id);
CREATE INDEX IF NOT EXISTS tickets_ticket_tier_id_idx ON public.tickets(ticket_tier_id);

-- tiers
ALTER TABLE public.ticket_tiers
  ADD COLUMN IF NOT EXISTS capacity integer,
  ADD COLUMN IF NOT EXISTS quantity_sold integer NOT NULL DEFAULT 0;
UPDATE public.ticket_tiers tt SET quantity_sold = coalesce((SELECT sum(quantity) FROM public.tickets t WHERE t.ticket_tier_id=tt.id AND t.status<>'cancelled'),0);

-- access
REVOKE INSERT, UPDATE, DELETE ON public.tickets FROM anon, authenticated;
REVOKE ALL ON public.tickets FROM anon;
GRANT SELECT ON public.tickets TO authenticated;
GRANT ALL ON public.tickets TO service_role;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Organizers read their tickets" ON public.tickets;
DROP POLICY IF EXISTS "Org members read event tickets" ON public.tickets;
CREATE POLICY "Org members read event tickets" ON public.tickets FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = tickets.event_id
  AND (public.is_org_member(auth.uid(), e.organization_id) OR public.has_role(auth.uid(),'platform_admin'))));

-- registration
CREATE OR REPLACE FUNCTION public.register_for_event(
  p_event_id uuid, p_ticket_tier_id uuid, p_buyer_name text, p_buyer_email text,
  p_buyer_phone text DEFAULT NULL, p_quantity integer DEFAULT 1,
  p_payment_status public.ticket_payment_status DEFAULT NULL)
RETURNS SETOF public.tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ev public.events%ROWTYPE; tier public.ticket_tiers%ROWTYPE;
  email text := lower(trim(coalesce(p_buyer_email,'')));
  nm text := trim(coalesce(p_buyer_name,''));
  cap integer; code text; pay public.ticket_payment_status;
BEGIN
  IF nm = '' OR length(nm) > 120 THEN RAISE EXCEPTION 'Please enter your name'; END IF;
  IF email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(email) > 255 THEN RAISE EXCEPTION 'Please enter a valid email'; END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10 THEN RAISE EXCEPTION 'Quantity must be between 1 and 10'; END IF;

  SELECT * INTO ev FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR ev.status <> 'published' OR ev.deleted_at IS NOT NULL OR NOT public.is_org_public(ev.organization_id) THEN
    RAISE EXCEPTION 'Event is not available for registration'; END IF;

  SELECT * INTO tier FROM public.ticket_tiers WHERE id = p_ticket_tier_id FOR UPDATE;
  IF NOT FOUND OR tier.event_id <> ev.id THEN RAISE EXCEPTION 'Ticket type does not belong to this event'; END IF;
  IF tier.sales_start IS NOT NULL AND now() < tier.sales_start THEN RAISE EXCEPTION 'Sales have not started'; END IF;
  IF tier.sales_end IS NOT NULL AND now() > tier.sales_end THEN RAISE EXCEPTION 'Sales have ended'; END IF;

  IF EXISTS (SELECT 1 FROM public.tickets WHERE event_id = ev.id AND lower(buyer_email) = email AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'This email is already registered for this event'; END IF;

  cap := coalesce(tier.capacity, tier.quantity);
  IF tier.quantity_sold + p_quantity > cap THEN RAISE EXCEPTION 'Not enough tickets left'; END IF;
  UPDATE public.ticket_tiers SET quantity_sold = quantity_sold + p_quantity WHERE id = tier.id;

  pay := CASE WHEN tier.price <= 0 THEN 'free'::public.ticket_payment_status ELSE 'pending' END;
  LOOP
    code := 'EH-' || upper(substr(encode(extensions.gen_random_bytes(6),'hex'),1,8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets WHERE ticket_code = code);
  END LOOP;

  RETURN QUERY INSERT INTO public.tickets (event_id, ticket_tier_id, buyer_name, buyer_email, buyer_phone, quantity, ticket_code, payment_status, status)
  VALUES (ev.id, tier.id, nm, email, nullif(trim(coalesce(p_buyer_phone,'')),''), p_quantity, code, pay, 'valid')
  RETURNING *;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'This email is already registered for this event';
END; $$;

CREATE OR REPLACE FUNCTION public.lookup_ticket(_ticket_code text, _buyer_email text DEFAULT NULL)
RETURNS TABLE(ticket_code text, buyer_name text, buyer_email text, quantity integer,
  status public.registration_status, payment_status public.ticket_payment_status, created_at timestamptz,
  event_id uuid, event_title text, event_slug text, event_venue text, ticket_tier_id uuid, ticket_tier_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.ticket_code, t.buyer_name, t.buyer_email, t.quantity, t.status, t.payment_status, t.created_at,
         e.id, e.title, e.slug, e.venue, tt.id, tt.name
  FROM public.tickets t JOIN public.events e ON e.id = t.event_id JOIN public.ticket_tiers tt ON tt.id = t.ticket_tier_id
  WHERE t.ticket_code = upper(trim(_ticket_code))
    AND (_buyer_email IS NULL OR lower(t.buyer_email) = lower(trim(_buyer_email)))
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.register_for_event(uuid,uuid,text,text,text,integer,public.ticket_payment_status) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lookup_ticket(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_for_event(uuid,uuid,text,text,text,integer,public.ticket_payment_status) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_ticket(text,text) TO anon, authenticated;