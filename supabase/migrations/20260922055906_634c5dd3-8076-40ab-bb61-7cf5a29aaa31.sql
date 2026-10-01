
CREATE TYPE public.app_role AS ENUM ('platform_admin','org_owner','org_member');
CREATE TYPE public.org_status AS ENUM ('active','suspended','pending');
CREATE TYPE public.fee_mode AS ENUM ('included','added');

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  brand_color text NOT NULL DEFAULT '#1F6F5C',
  bio text,
  paystack_subaccount_code text,
  platform_fee_percent numeric(5,2) NOT NULL DEFAULT 7,
  fee_mode public.fee_mode NOT NULL DEFAULT 'included',
  status public.org_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  email text,
  avatar_url text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'org_member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE public.invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24),'hex'),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role public.app_role NOT NULL DEFAULT 'org_member',
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  used_at timestamptz,
  used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT ALL ON public.organization_members TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invites TO authenticated;
GRANT ALL ON public.invites TO service_role;

-- security definer helpers
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(_user_id uuid, _org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = _user_id AND organization_id = _org_id)
$$;

CREATE OR REPLACE FUNCTION public.is_org_owner(_user_id uuid, _org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = _user_id AND organization_id = _org_id AND role = 'org_owner')
$$;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read own orgs" ON public.organizations FOR SELECT TO authenticated
  USING (public.is_org_member(auth.uid(), id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "platform admin insert orgs" ON public.organizations FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin update orgs" ON public.organizations FOR UPDATE TO authenticated
  USING (public.is_org_owner(auth.uid(), id) OR public.has_role(auth.uid(),'platform_admin'))
  WITH CHECK (public.is_org_owner(auth.uid(), id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "platform admin delete orgs" ON public.organizations FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'));

CREATE POLICY "read own profile or teammates" ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.has_role(auth.uid(),'platform_admin')
    OR EXISTS (
      SELECT 1 FROM public.organization_members m1
      JOIN public.organization_members m2 ON m1.organization_id = m2.organization_id
      WHERE m1.user_id = auth.uid() AND m2.user_id = public.profiles.id
    )
  );
CREATE POLICY "insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'platform_admin'));

CREATE POLICY "read members of my orgs" ON public.organization_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_org_member(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin manage members" ON public.organization_members FOR INSERT TO authenticated
  WITH CHECK (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin update members" ON public.organization_members FOR UPDATE TO authenticated
  USING (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'))
  WITH CHECK (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin delete members" ON public.organization_members FOR DELETE TO authenticated
  USING (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));

CREATE POLICY "read invites of my orgs" ON public.invites FOR SELECT TO authenticated
  USING (public.is_org_member(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin create invites" ON public.invites FOR INSERT TO authenticated
  WITH CHECK (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));
CREATE POLICY "owners or admin delete invites" ON public.invites FOR DELETE TO authenticated
  USING (public.is_org_owner(auth.uid(), organization_id) OR public.has_role(auth.uid(),'platform_admin'));

-- profile auto-creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'full_name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER orgs_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- public invite preview (anon allowed, minimal data)
CREATE OR REPLACE FUNCTION public.get_invite_preview(_token text)
RETURNS TABLE (email text, role public.app_role, organization_name text, expires_at timestamptz, valid boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.email, i.role, o.name, i.expires_at,
         (i.used_at IS NULL AND i.expires_at > now()) AS valid
  FROM public.invites i JOIN public.organizations o ON o.id = i.organization_id
  WHERE i.token = _token
$$;
GRANT EXECUTE ON FUNCTION public.get_invite_preview(text) TO anon, authenticated;

-- accept invite: called by the newly signed-in user
CREATE OR REPLACE FUNCTION public.accept_invite(_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.invites%ROWTYPE; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO inv FROM public.invites WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invite not found'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'Invite already used'; END IF;
  IF inv.expires_at <= now() THEN RAISE EXCEPTION 'Invite expired'; END IF;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (inv.organization_id, uid, inv.role)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  INSERT INTO public.user_roles (user_id, role) VALUES (uid, inv.role)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.invites SET used_at = now(), used_by = uid WHERE id = inv.id;
  RETURN inv.organization_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.accept_invite(text) TO authenticated;
