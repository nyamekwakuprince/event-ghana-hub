DROP POLICY IF EXISTS "read members of my orgs" ON public.organization_members;

CREATE POLICY "read members of my orgs" ON public.organization_members
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_org_member(auth.uid(), organization_id)
  OR public.has_role(auth.uid(), 'platform_admin')
);