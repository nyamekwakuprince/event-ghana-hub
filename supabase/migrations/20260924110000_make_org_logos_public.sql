INSERT INTO storage.buckets (id, name, public)
VALUES ('org-logos', 'org-logos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Anyone can view organization logos" ON storage.objects;
CREATE POLICY "Anyone can view organization logos"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'org-logos');