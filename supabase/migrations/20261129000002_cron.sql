-- Runs the scan every 10 minutes and cleans up old data daily.
-- Needs two Vault secrets, created once (SQL editor), never committed:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'scan_secret');
-- The scan function reads scan_secret via public.jarvis_scan_secret(), so no SCAN_SECRET function secret is needed.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'jarvis-scan',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/scan',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'scan_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

select cron.schedule(
  'jarvis-cleanup',
  '0 3 * * *',
  $$
  delete from public.price_observations where observed_at < now() - interval '30 days';
  delete from public.listings l
    where l.seen_at < now() - interval '30 days'
      and not exists (select 1 from public.deals d where d.listing_id = l.id)
      and not exists (select 1 from public.purchases p where p.listing_id = l.id);
  $$
);
