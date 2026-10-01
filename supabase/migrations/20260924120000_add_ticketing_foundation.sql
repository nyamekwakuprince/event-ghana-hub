DO $$
BEGIN
  CREATE TYPE public.order_status AS ENUM ('pending', 'paid', 'failed', 'cancelled', 'expired');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE public.ticket_status AS ENUM ('issued', 'void');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  customer_email text NOT NULL,
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  status public.order_status NOT NULL DEFAULT 'pending',
  paystack_reference text UNIQUE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  tier_id uuid NOT NULL REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, tier_id)
);

CREATE TABLE IF NOT EXISTS public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  tier_id uuid NOT NULL REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE,
  status public.ticket_status NOT NULL DEFAULT 'issued',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_event_status_idx ON public.orders (event_id, status);
CREATE INDEX IF NOT EXISTS order_items_tier_id_idx ON public.order_items (tier_id);
CREATE INDEX IF NOT EXISTS tickets_order_id_idx ON public.tickets (order_id);

GRANT SELECT ON public.orders, public.order_items, public.tickets TO authenticated;
GRANT ALL ON public.orders, public.order_items, public.tickets TO service_role;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizers read their event orders" ON public.orders;
CREATE POLICY "Organizers read their event orders" ON public.orders
FOR SELECT TO authenticated
USING (public.is_org_member(auth.uid(), organization_id) OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Organizers read their order items" ON public.order_items;
CREATE POLICY "Organizers read their order items" ON public.order_items
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (public.is_org_member(auth.uid(), o.organization_id) OR public.has_role(auth.uid(), 'platform_admin'))));

DROP POLICY IF EXISTS "Organizers read their tickets" ON public.tickets;
CREATE POLICY "Organizers read their tickets" ON public.tickets
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (public.is_org_member(auth.uid(), o.organization_id) OR public.has_role(auth.uid(), 'platform_admin'))));

CREATE OR REPLACE FUNCTION public.prevent_event_organization_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    AND NOT public.has_role(auth.uid(), 'platform_admin') THEN
    RAISE EXCEPTION 'Event organization cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_event_organization_changes ON public.events;
CREATE TRIGGER prevent_event_organization_changes
BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.prevent_event_organization_changes();

CREATE OR REPLACE FUNCTION public.prevent_ticket_tier_event_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.event_id IS DISTINCT FROM OLD.event_id
    AND NOT public.has_role(auth.uid(), 'platform_admin') THEN
    RAISE EXCEPTION 'Ticket tier event cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_ticket_tier_event_changes ON public.ticket_tiers;
CREATE TRIGGER prevent_ticket_tier_event_changes
BEFORE UPDATE ON public.ticket_tiers
FOR EACH ROW EXECUTE FUNCTION public.prevent_ticket_tier_event_changes();

CREATE OR REPLACE FUNCTION public.update_order_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.update_order_updated_at();

CREATE OR REPLACE FUNCTION public.expire_pending_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE expired_count integer;
BEGIN
  UPDATE public.orders
  SET status = 'expired'
  WHERE status = 'pending' AND expires_at <= now();
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$$;
