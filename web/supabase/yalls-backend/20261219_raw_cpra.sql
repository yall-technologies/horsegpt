-- Add-only (Dec 19 2026): raw.cpra_results_posts and raw.cpra_results_rows, made by
-- scripts/loaders/cpra/load.py from rodeocanada.com results posts (public WordPress feed).
-- Also one new pipeline.sources row (cpra). Undo: UNDO_20261219_raw_cpra.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/cpra/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.cpra_results_posts (
  post_id int primary key, posted_at timestamptz, title text, page_text text, row_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.cpra_results_rows (
  post_id int not null, row_no int not null, event text, round_name text, place text, contestant text, stock text,
  mark text, money numeric, source_url text not null, pulled_at timestamptz not null, primary key (post_id, row_no));
insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, enabled, fields_wanted, client_module, note)
values ('cpra', 'CPRA Pro Rodeo Canada', 'https://rodeocanada.com', 'pro rodeo entries + results', 'none', 6, '7 days',
        false, 'daysheets, entries, results, standings', 'cpra',
        'Results posts via the public WordPress feed; robots allows all')
on conflict (slug) do nothing;
