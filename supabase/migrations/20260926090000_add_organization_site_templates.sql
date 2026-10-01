ALTER TABLE public.organizations
  ADD COLUMN site_template text NOT NULL DEFAULT 'classic'
    CHECK (site_template IN ('classic', 'editorial', 'minimal')),
  ADD COLUMN use_photo_hero boolean NOT NULL DEFAULT false;

DROP FUNCTION IF EXISTS public.get_public_organization(text);

CREATE FUNCTION public.get_public_organization(_slug text)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  bio text,
  logo_url text,
  brand_palette jsonb,
  site_template text,
  use_photo_hero boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.name, o.slug, o.bio, o.logo_url, o.brand_palette,
         o.site_template, o.use_photo_hero
  FROM public.organizations o
  WHERE o.slug = _slug AND o.status = 'active'
$$;

GRANT EXECUTE ON FUNCTION public.get_public_organization(text) TO anon, authenticated;