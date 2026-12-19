-- Add-only (Dec 19 2026): raw.cpra_prca_rodeo_links - which CPRA results post (rodeocanada.com) holds the results
-- of each Canadian rodeo the PRCA feed lists without results. Match: post title starts with the rodeo name
-- (method 'title'), else the post text names the town within 21 days of the rodeo (method 'town').
-- One-time match, so its limits are written here rather than settings: circuit_id 12 is the PRCA feed's Canadian
-- circuit, run_count 0 means the feed has no results for that rodeo, and 21 days covers a results post going up
-- after a multi-day rodeo. Rodeo names and towns are escaped before ilike so % or _ in a name can't act as a wildcard
-- (none of the 57 names had one when this ran). Undo: UNDO_20261219_raw_cpra_prca_links.sql.
create table if not exists raw.cpra_prca_rodeo_links (
  prca_rodeo_id int primary key, cpra_post_id int not null, method text not null, days_apart int,
  source_url text not null, pulled_at timestamptz not null default now(),
  row_uuid uuid not null default gen_random_uuid());
insert into raw.cpra_prca_rodeo_links (prca_rodeo_id, cpra_post_id, method, days_apart, source_url)
select distinct on (r.rodeo_id) r.rodeo_id, p.post_id,
       case when p.title ilike replace(replace(replace(r.name, '\', '\\'), '%', '\%'), '_', '\_') || '%' then 'title' else 'town' end,
       abs(p.posted_at::date - r.start_date), p.source_url
from raw.prca_rodeos_pull r
join raw.cpra_results_posts p on abs(p.posted_at::date - r.start_date) <= 21
 and (p.title ilike replace(replace(replace(r.name, '\', '\\'), '%', '\%'), '_', '\_') || '%' or p.page_text ilike '%' || replace(replace(replace(upper(r.city), '\', '\\'), '%', '\%'), '_', '\_') || '%')
where r.run_count = 0 and r.circuit_id = 12
order by r.rodeo_id, (p.title ilike replace(replace(replace(r.name, '\', '\\'), '%', '\%'), '_', '\_') || '%') desc, abs(p.posted_at::date - r.start_date)
on conflict do nothing;
