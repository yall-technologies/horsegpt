-- yalls-backend: rodeo season rules as DATA (no hardcoded dates in standings code).
-- Every standings board that sums money by season must call horsegpt_read.season_for(...).
-- Undo: web/supabase/registry/UNDO_20261216k_season_rules.sql
begin;

create table if not exists horsegpt_read.season_rules (
  assoc               text primary key,          -- 'wpra' | 'prca'
  season_start_mmdd   text not null,             -- first day of a season, e.g. '10-01' (season N = Oct 1 of N-1 .. Sep 30 of N)
  nfr_counts_to       text not null check (nfr_counts_to in ('date','ending')),
                                                -- 'date'  = NFR (December) counts in the season its dates fall in (= next season). Kinnon's rule, Dec 16.
                                                -- 'ending'= NFR counts back to the season that just ended (what WPRA/PRCA publish for world titles).
  circuit_finals_counts_to text not null default 'date',  -- PRCA 2025 Circuit Finals Ground Rules 1(b): 2025 CF money counts toward 2026 standings
  count_jackpots      boolean not null default false,     -- world standings are rodeo money only
  max_counted_rodeos  integer,                            -- null = no cap known (UNKNOWN in WPRA rulebook text we could read)
  source_urls         text[] not null,
  note                text,
  updated_at          timestamptz not null default now()
);

create table if not exists horsegpt_read.season_event_rules (
  assoc      text not null,
  match_kind text not null check (match_kind in ('nfr','circuit_finals')),
  label_like text not null,      -- ILIKE pattern on the rodeo label
  month_from int not null,       -- only events starting in these months match
  month_to   int not null,
  primary key (assoc, match_kind, label_like)
);

insert into horsegpt_read.season_rules as r (assoc, season_start_mmdd, nfr_counts_to, circuit_finals_counts_to, count_jackpots, max_counted_rodeos, source_urls, note)
values
 ('wpra','10-01','ending','date',false,null,
  array['https://www.si.com/fannation/rodeo/news/2026-prca-wpra-world-standings-leaders-dawn-new-year',
        'https://services.wpra.com/api/file/rodeo/5330/2025%20Circuit%20Finals%20Ground%20Rulesv2.pdf',
        'https://wpra.com/pdfs/WPRA0128-Rulebook_2025.pdf'],
  'Season Oct 1 - Sep 30. NFR counts to the season that just ended (Kinnon card 08:32Z Dec 16: match official WPRA). Rodeo cap UNKNOWN.'),
 ('prca','10-01','ending','date',false,null,
  array['https://www.si.com/fannation/rodeo/news/2026-prca-wpra-world-standings-leaders-dawn-new-year',
        'https://services.wpra.com/api/file/rodeo/5330/2025%20Circuit%20Finals%20Ground%20Rulesv2.pdf'],
  'Same calendar as WPRA. PRCA boards show the published world standings as is.')
on conflict (assoc) do update set season_start_mmdd = excluded.season_start_mmdd, nfr_counts_to = excluded.nfr_counts_to,
  circuit_finals_counts_to = excluded.circuit_finals_counts_to, count_jackpots = excluded.count_jackpots,
  max_counted_rodeos = excluded.max_counted_rodeos, source_urls = excluded.source_urls, note = excluded.note, updated_at = now();

insert into horsegpt_read.season_event_rules values
 ('wpra','nfr','Las Vegas, NV %',12,12),
 ('prca','nfr','Las Vegas, NV %',12,12),
 ('wpra','circuit_finals','%Circuit Finals%',1,12)
on conflict do nothing;

-- Season for one result. p_label = rodeo label, p_kind = 'Rodeo' | 'Jackpot'.
-- Returns null when the result does not count toward standings (e.g. jackpot money).
create or replace function horsegpt_read.season_for(p_assoc text, p_start date, p_label text, p_kind text)
returns integer language sql stable set search_path = '' as $$
  select case
    when p_start is null then null
    when not r.count_jackpots and coalesce(p_kind,'') ilike 'jackpot%' then null
    else
      (extract(year from p_start)::int
        + case when r.season_start_mmdd <> '01-01' and to_char(p_start,'MM-DD') >= r.season_start_mmdd then 1 else 0 end)
      - case when r.nfr_counts_to = 'ending' and exists (
                 select 1 from horsegpt_read.season_event_rules e
                 where e.assoc = p_assoc and e.match_kind = 'nfr' and p_label ilike e.label_like
                   and extract(month from p_start) between e.month_from and e.month_to)
             then 1 else 0 end
  end
  from horsegpt_read.season_rules r where r.assoc = p_assoc
$$;

commit;
