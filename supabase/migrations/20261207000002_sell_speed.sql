-- Sell speed: the scan follows one new listing per search and run, and after a few days asks eBay
-- whether it is still online. sold = gone within the window (null = eBay could not tell).
alter table public.price_observations
  add column tracked boolean not null default false,
  add column checked_at timestamptz,
  add column sold boolean;

create index observations_due_checks on public.price_observations (observed_at)
  where tracked and checked_at is null;
create index observations_sell_samples on public.price_observations (search_id)
  where tracked and sold is not null;

-- Share of this kind sold within the window when the deal was found, null while unknown.
alter table public.deals add column sell_rate numeric;
