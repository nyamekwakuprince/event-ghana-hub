ALTER TABLE public.gallery_photos ADD COLUMN deleted_at timestamp with time zone;

DROP POLICY IF EXISTS "Public can view active org gallery photos" ON public.gallery_photos;
CREATE POLICY "Public can view active org gallery photos" ON public.gallery_photos FOR SELECT TO anon, authenticated USING (deleted_at IS NULL AND EXISTS (SELECT 1 FROM organizations o WHERE o.id = gallery_photos.organization_id AND o.status = 'active'::org_status));

DROP POLICY IF EXISTS "View gallery photos of active orgs or own org" ON public.gallery_photos;
CREATE POLICY "View gallery photos of active orgs or own org" ON public.gallery_photos FOR SELECT TO anon, authenticated USING ((deleted_at IS NULL AND is_org_public(organization_id) AND (event_id IS NULL OR EXISTS (SELECT 1 FROM events e WHERE e.id = gallery_photos.event_id AND e.organization_id = gallery_photos.organization_id AND e.status = 'published'::event_status AND e.deleted_at IS NULL))) OR is_org_member(auth.uid(), organization_id) OR has_role(auth.uid(), 'platform_admin'::app_role));

CREATE OR REPLACE FUNCTION public.purge_expired_deleted_gallery_photos()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE deleted_count integer;
BEGIN
  DELETE FROM public.gallery_photos WHERE deleted_at < now() - interval '30 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$function$;