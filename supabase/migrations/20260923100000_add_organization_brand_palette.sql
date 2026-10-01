ALTER TABLE public.organizations
  ADD COLUMN brand_palette jsonb NOT NULL DEFAULT jsonb_build_object(
    'primary', '#1F6F5C',
    'secondary', '#F3F0E4',
    'accent', '#D6A84F',
    'text', '#18352D'
  );

UPDATE public.organizations
SET brand_palette = jsonb_build_object(
  'primary', COALESCE(NULLIF(brand_color, ''), '#1F6F5C'),
  'secondary', '#F3F0E4',
  'accent', '#D6A84F',
  'text', '#18352D'
);

ALTER TABLE public.organizations DROP COLUMN brand_color;

CREATE OR REPLACE FUNCTION public.get_public_organization(_slug text)
RETURNS TABLE (id uuid, name text, slug text, bio text, logo_url text, brand_palette jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.name, o.slug, o.bio, o.logo_url, o.brand_palette
  FROM public.organizations o
  WHERE o.slug = _slug AND o.status = 'active'
$$;

GRANT EXECUTE ON FUNCTION public.get_public_organization(text) TO anon, authenticated;