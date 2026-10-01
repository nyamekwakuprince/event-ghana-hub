REVOKE EXECUTE ON FUNCTION public.lookup_ticket(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.lookup_ticket(text, text) TO authenticated;