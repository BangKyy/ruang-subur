-- Fungsi trigger tidak perlu bisa dipanggil lewat /rest/v1/rpc.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_event_count() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
