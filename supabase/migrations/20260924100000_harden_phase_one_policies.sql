-- Keep invite roles and acceptance bound to the intended organization account.
DROP POLICY IF EXISTS "owners or admin create invites" ON public.invites;
CREATE POLICY "owners or admin create invites" ON public.invites
FOR INSERT TO authenticated
WITH CHECK (
  role IN ('org_owner', 'org_member')
  AND (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(), 'platform_admin'))
);

CREATE OR REPLACE FUNCTION public.accept_invite(_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.invites%ROWTYPE;
  uid uuid := auth.uid();
  current_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO inv FROM public.invites WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invite not found'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'Invite already used'; END IF;
  IF inv.expires_at <= now() THEN RAISE EXCEPTION 'Invite expired'; END IF;
  IF inv.role NOT IN ('org_owner', 'org_member') THEN RAISE EXCEPTION 'Invalid invite role'; END IF;
  IF lower(trim(inv.email)) <> current_email THEN RAISE EXCEPTION 'Invite email does not match signed-in account'; END IF;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (inv.organization_id, uid, inv.role)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  INSERT INTO public.user_roles (user_id, role) VALUES (uid, inv.role)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.invites SET used_at = now(), used_by = uid WHERE id = inv.id;
  RETURN inv.organization_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_protected_org_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') AND (
    NEW.status IS DISTINCT FROM OLD.status OR
    NEW.platform_fee_percent IS DISTINCT FROM OLD.platform_fee_percent OR
    NEW.paystack_subaccount_code IS DISTINCT FROM OLD.paystack_subaccount_code
  ) THEN
    RAISE EXCEPTION 'Only platform admins can change protected organization fields';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_protected_org_changes ON public.organizations;
CREATE TRIGGER prevent_protected_org_changes
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.prevent_protected_org_changes();

CREATE OR REPLACE FUNCTION public.prevent_platform_membership_roles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role = 'platform_admin' AND NOT public.has_role(auth.uid(), 'platform_admin') THEN
    RAISE EXCEPTION 'Only platform admins can assign platform_admin';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_platform_membership_roles ON public.organization_members;
CREATE TRIGGER prevent_platform_membership_roles
BEFORE INSERT OR UPDATE ON public.organization_members
FOR EACH ROW EXECUTE FUNCTION public.prevent_platform_membership_roles();

DROP POLICY IF EXISTS "Public can view published events" ON public.events;
CREATE POLICY "Public can view published events" ON public.events
FOR SELECT TO anon, authenticated
USING (
  status = 'published'
  AND deleted_at IS NULL
  AND public.is_org_public(organization_id)
);

DROP POLICY IF EXISTS "Public can view tiers for published events" ON public.ticket_tiers;
CREATE POLICY "Public can view tiers for published events" ON public.ticket_tiers
FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = event_id
      AND e.status = 'published'
      AND e.deleted_at IS NULL
      AND public.is_org_public(e.organization_id)
  )
);

DROP POLICY IF EXISTS "View gallery photos of active orgs or own org" ON public.gallery_photos;
CREATE POLICY "View gallery photos of active orgs or own org" ON public.gallery_photos
FOR SELECT TO anon, authenticated
USING (
  (
    public.is_org_public(organization_id)
    AND (
      event_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = event_id
          AND e.organization_id = gallery_photos.organization_id
          AND e.status = 'published'
          AND e.deleted_at IS NULL
      )
    )
  )
  OR public.is_org_member(auth.uid(), organization_id)
  OR public.has_role(auth.uid(), 'platform_admin')
);