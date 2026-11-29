-- Jarvis phase 1 schema. All tables are readable/writable only by logged-in users (Toni) and the service role.

create table public.searches (
  id uuid primary key default gen_random_uuid(),
  query text not null,
  max_price numeric,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('ebay', 'vinted', 'kleinanzeigen')),
  external_id text not null,
  search_id uuid references public.searches on delete set null,
  title text not null,
  brand text,
  size text,
  condition text,
  price numeric not null,
  shipping numeric,
  currency text not null default 'EUR',
  url text not null,
  image_urls text[] not null default '{}',
  description text,
  seller_feedback_count int,
  listed_at timestamptz,
  seen_at timestamptz not null default now(),
  unique (platform, external_id)
);

create table public.price_observations (
  id bigint generated always as identity primary key,
  search_id uuid references public.searches on delete cascade,
  platform text not null,
  external_id text not null,
  price numeric not null,
  observed_at timestamptz not null default now()
);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null unique references public.listings on delete cascade,
  market_value numeric not null,
  margin_eur numeric not null,
  margin_pct numeric not null,
  score int not null,
  comps_count int not null,
  confidence numeric not null default 0,
  warnings text[] not null default '{}',
  notified boolean not null default false,
  dismissed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings on delete set null,
  title text not null,
  brand text,
  size text,
  condition text,
  measurements text,
  buy_price numeric not null,
  target_price numeric,
  image_url text,
  url text,
  sold_price numeric,
  sold_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.settings (
  key text primary key,
  value jsonb not null
);

create index listings_search_seen on public.listings (search_id, seen_at);
create index observations_search_time on public.price_observations (search_id, observed_at);
create index deals_score on public.deals (score desc) where not dismissed;

do $$
declare t text;
begin
  foreach t in array array['searches','listings','price_observations','deals','purchases','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "logged in full access" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Fees: check https://www.ebay.de and https://www.vinted.de fee pages before going live and adjust here.
insert into public.settings (key, value) values
  ('fees', '{"ebay":{"buyerFee":0,"buyerFeePct":0,"sellFeePct":0,"shippingSell":4.99},"vinted":{"buyerFee":0.70,"buyerFeePct":0.05,"sellFeePct":0,"shippingSell":4.99},"kleinanzeigen":{"buyerFee":0,"buyerFeePct":0,"sellFeePct":0,"shippingSell":4.99}}'),
  ('default_shipping_buy', '4.99'),
  ('min_margin_eur', '10'),
  ('min_score', '50'),
  ('notify_score', '75');
