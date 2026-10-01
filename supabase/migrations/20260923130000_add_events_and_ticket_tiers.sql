CREATE TYPE public.event_status AS ENUM ('draft', 'published');

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text NOT NULL,
  description text,
  image_url text,
  venue text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status public.event_status NOT NULL DEFAULT 'draft',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, slug),
  CONSTRAINT events_dates_valid CHECK (ends_at > starts_at)
);

CREATE TABLE public.ticket_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  admits_per_ticket integer NOT NULL DEFAULT 1 CHECK (admits_per_ticket > 0),
  sales_start timestamptz,
  sales_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticket_sales_dates_valid CHECK (sales_end IS NULL OR sales_start IS NULL OR sales_end > sales_start)
);

CREATE INDEX events_organization_id_idx ON public.events (organization_id);
CREATE INDEX events_deleted_at_idx ON public.events (deleted_at);
CREATE INDEX ticket_tiers_event_id_idx ON public.ticket_tiers (event_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_tiers TO authenticated;
GRANT ALL ON public.ticket_tiers TO service_role;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members manage own organization events" ON public.events
FOR ALL TO authenticated
USING (public.is_org_member(auth.uid(), organization_id) OR public.has_role(auth.uid(), 'platform_admin'))
WITH CHECK (public.is_org_member(auth.uid(), organization_id) OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "members manage own organization ticket tiers" ON public.ticket_tiers
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = event_id
      AND (public.is_org_member(auth.uid(), e.organization_id) OR public.has_role(auth.uid(), 'platform_admin'))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = event_id
      AND (public.is_org_member(auth.uid(), e.organization_id) OR public.has_role(auth.uid(), 'platform_admin'))
  )
);

CREATE OR REPLACE FUNCTION public.purge_expired_deleted_events()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE deleted_count integer;
BEGIN
  DELETE FROM public.events WHERE deleted_at < now() - interval '30 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_event_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER events_updated_at BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.update_event_updated_at();
CREATE TRIGGER ticket_tiers_updated_at BEFORE UPDATE ON public.ticket_tiers
FOR EACH ROW EXECUTE FUNCTION public.update_event_updated_at();

INSERT INTO storage.buckets (id, name, public)
VALUES ('event-images', 'event-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Members can view event images"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'event-images');

CREATE POLICY "Members can upload event images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'event-images'
  AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid)
);

CREATE POLICY "Members can update event images"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'event-images'
  AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid)
);

CREATE POLICY "Members can delete event images"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'event-images'
  AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid)
);