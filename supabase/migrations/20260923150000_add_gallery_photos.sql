CREATE TABLE public.gallery_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX gallery_photos_organization_id_idx ON public.gallery_photos (organization_id);
CREATE INDEX gallery_photos_event_id_idx ON public.gallery_photos (event_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.gallery_photos TO authenticated;
GRANT SELECT ON public.gallery_photos TO anon;
GRANT ALL ON public.gallery_photos TO service_role;

ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view public gallery photos" ON public.gallery_photos
FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Members manage own gallery photos" ON public.gallery_photos
FOR INSERT TO authenticated
WITH CHECK (public.is_org_member(auth.uid(), organization_id));

CREATE POLICY "Members update own gallery photos" ON public.gallery_photos
FOR UPDATE TO authenticated
USING (public.is_org_member(auth.uid(), organization_id))
WITH CHECK (public.is_org_member(auth.uid(), organization_id));

CREATE POLICY "Members delete own gallery photos" ON public.gallery_photos
FOR DELETE TO authenticated
USING (public.is_org_member(auth.uid(), organization_id));

CREATE POLICY "Public can view published events" ON public.events
FOR SELECT TO anon, authenticated
USING (status = 'published' AND deleted_at IS NULL);

CREATE POLICY "Public can view tiers for published events" ON public.ticket_tiers
FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.status = 'published' AND e.deleted_at IS NULL));

INSERT INTO storage.buckets (id, name, public)
VALUES ('gallery-images', 'gallery-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view gallery images" ON storage.objects
FOR SELECT TO public USING (bucket_id = 'gallery-images');

CREATE POLICY "Members upload gallery images" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'gallery-images' AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid));

CREATE POLICY "Members delete gallery images" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'gallery-images' AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid));