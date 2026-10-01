REVOKE EXECUTE ON FUNCTION public.purge_expired_deleted_gallery_photos() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_deleted_gallery_photos() TO service_role;