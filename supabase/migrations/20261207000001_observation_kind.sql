-- Kind of garment per observed price (hoodie, jacke, tshirt …), so market values compare like with like.
alter table public.price_observations add column kind text;
create index observations_search_kind_time on public.price_observations (search_id, kind, observed_at);
