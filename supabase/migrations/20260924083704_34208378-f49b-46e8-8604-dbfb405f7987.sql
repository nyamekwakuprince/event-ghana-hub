CREATE OR REPLACE FUNCTION public.is_org_public(_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organizations WHERE id = _org_id AND status = 'active')
$$;
REVOKE ALL ON FUNCTION public.is_org_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_org_public(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view public gallery photos" ON public.gallery_photos;
CREATE POLICY "View gallery photos of active orgs or own org" ON public.gallery_photos
FOR SELECT TO anon, authenticated
USING (
  public.is_org_public(organization_id)
  OR public.is_org_member(auth.uid(), organization_id)
  OR public.has_role(auth.uid(), 'platform_admin')
);

DROP POLICY IF EXISTS "Anyone can view gallery images" ON storage.objects;
CREATE POLICY "Members list gallery images" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'gallery-images' AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid));

DROP POLICY IF EXISTS "Members can view event images" ON storage.objects;
CREATE POLICY "Members list event images" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'event-images' AND public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid));