-- Storage policies for org logos: files live under <organization_id>/...
CREATE POLICY "Org members can read their org logos"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'org-logos'
  AND (
    public.is_org_member(auth.uid(), (storage.foldername(name))[1]::uuid)
    OR public.has_role(auth.uid(), 'platform_admin')
  )
);

CREATE POLICY "Org owners can upload their org logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'org-logos'
  AND (
    public.is_org_owner(auth.uid(), (storage.foldername(name))[1]::uuid)
    OR public.has_role(auth.uid(), 'platform_admin')
  )
);

CREATE POLICY "Org owners can update their org logos"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'org-logos'
  AND (
    public.is_org_owner(auth.uid(), (storage.foldername(name))[1]::uuid)
    OR public.has_role(auth.uid(), 'platform_admin')
  )
);

CREATE POLICY "Org owners can delete their org logos"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'org-logos'
  AND (
    public.is_org_owner(auth.uid(), (storage.foldername(name))[1]::uuid)
    OR public.has_role(auth.uid(), 'platform_admin')
  )
);

-- Owners can remove members of their organization (not themselves via UI, enforced client-side)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'organization_members'
      AND cmd = 'DELETE'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Owners can remove members"
      ON public.organization_members FOR DELETE TO authenticated
      USING (
        public.is_org_owner(auth.uid(), organization_id)
        OR public.has_role(auth.uid(), 'platform_admin')
      )
    $p$;
  END IF;
END $$;