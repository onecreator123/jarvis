-- Lets the scan function read the cron job's secret from Vault, so nobody has to copy it by hand.
-- Only the service role (used by the scan function) may call it.
create or replace function public.jarvis_scan_secret()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'scan_secret' limit 1;
$$;

revoke all on function public.jarvis_scan_secret() from public, anon, authenticated;
grant execute on function public.jarvis_scan_secret() to service_role;
