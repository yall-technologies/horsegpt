-- yalls-backend (wrzrymnfrtfskgvzbkwh): turn row security ON for the 66 tables that had it off.
-- WRITTEN 2026-12-16, NOT RUN. Needs Kinnon's yes in chat + a fresh backup first.
--
-- Checked live 2026-12-16 ~21:20Z before writing this:
--  * None of these 66 tables is granted to anon, authenticated or PUBLIC, and anon/authenticated
--    have no USAGE on raw, horsegpt_read, barrel_db, prca_db, meta or link. So the website keys
--    could not read them through the API. Row security is the second lock that should be on anyway
--    (claim_contacts holds ~145k contacts; backups hold copies of business contacts).
--  * Roles with grants on them: postgres (bypasses row security, so the MacBook load scripts keep
--    working) and yalls_publish (NOLOGIN, does not bypass). yalls_publish gets an allow-all policy
--    on the 41 raw/meta/link tables it is granted, so anything that runs as it keeps working.
--  * No policy for anon/authenticated = they see nothing, even if a grant is added later by mistake.
-- UNDO: UNDO_20261216y_rls_on_66_tables.sql

begin;
alter table barrel_db."bbr_results_stage" enable row level security;
alter table horsegpt_read."businesses_bak_20261216h" enable row level security;
alter table horsegpt_read."businesses_bak_20261216i" enable row level security;
alter table horsegpt_read."businesses_bak_20261216j" enable row level security;
alter table horsegpt_read."businesses_bak_20261216m" enable row level security;
alter table horsegpt_read."claim_contacts" enable row level security;
alter table horsegpt_read."ent_archive" enable row level security;
alter table horsegpt_read."ent_horse" enable row level security;
alter table horsegpt_read."ent_horse_person" enable row level security;
alter table horsegpt_read."ent_keep" enable row level security;
alter table horsegpt_read."ent_nick" enable row level security;
alter table horsegpt_read."ent_person" enable row level security;
alter table horsegpt_read."ent_sale" enable row level security;
alter table horsegpt_read."ent_stats" enable row level security;
alter table horsegpt_read."fix_20261216j" enable row level security;
alter table horsegpt_read."listing_type_bak_20261216h" enable row level security;
alter table horsegpt_read."listing_type_bak_20261216i" enable row level security;
alter table horsegpt_read."listing_type_bak_20261216j" enable row level security;
alter table horsegpt_read."results_coverage_by_source" enable row level security;
alter table horsegpt_read."season_event_rules" enable row level security;
alter table horsegpt_read."season_rules" enable row level security;
alter table link."xref" enable row level security;
alter table meta."_publish_log" enable row level security;
alter table meta."file_index" enable row level security;
alter table meta."layout_map" enable row level security;
alter table meta."migration_log" enable row level security;
alter table prca_db."runs_archive_dupes" enable row level security;
alter table prca_db."runs_season_fix_log" enable row level security;
alter table raw."45col" enable row level security;
alter table raw."abcra_apra" enable row level security;
alter table raw."allbreed_identity" enable row level security;
alter table raw."allbreed_pedigree" enable row level security;
alter table raw."arena_saddl_events" enable row level security;
alter table raw."au_events" enable row level security;
alter table raw."barrel_results" enable row level security;
alter table raw."barrel_riders" enable row level security;
alter table raw."bpitaly" enable row level security;
alter table raw."bpitaly_events" enable row level security;
alter table raw."breeder_person" enable row level security;
alter table raw."businesses_bak_eq032_20261128" enable row level security;
alter table raw."businesses_bak_eq035_20261128" enable row level security;
alter table raw."classes" enable row level security;
alter table raw."cutting_racing" enable row level security;
alter table raw."entity_links" enable row level security;
alter table raw."events" enable row level security;
alter table raw."fact_entries" enable row level security;
alter table raw."fact_payoffs_official" enable row level security;
alter table raw."fact_runs_2024_c02f93c0" enable row level security;
alter table raw."fact_runs_2025_4b5a0cd2" enable row level security;
alter table raw."fact_runs_2027_68f8cddd" enable row level security;
alter table raw."ncha_italy" enable row level security;
alter table raw."ncha_italy_events" enable row level security;
alter table raw."prca_api_gb" enable row level security;
alter table raw."producer_people" enable row level security;
alter table raw."products" enable row level security;
alter table raw."program_index" enable row level security;
alter table raw."saddlebook_events" enable row level security;
alter table raw."saddlebook_results" enable row level security;
alter table raw."sgp_brasil" enable row level security;
alter table raw."sgp_brasil_events" enable row level security;
alter table raw."split_timing" enable row level security;
alter table raw."split_timing_events" enable row level security;
alter table raw."urls" enable row level security;
alter table raw."websites" enable row level security;
alter table raw."wpra_archive" enable row level security;
alter table raw."wpra_results" enable row level security;

create policy yalls_publish_all on link."xref" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on meta."_publish_log" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on meta."file_index" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on meta."layout_map" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on meta."migration_log" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."45col" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."abcra_apra" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."allbreed_identity" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."allbreed_pedigree" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."arena_saddl_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."au_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."barrel_results" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."barrel_riders" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."bpitaly" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."bpitaly_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."breeder_person" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."classes" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."cutting_racing" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."entity_links" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."fact_entries" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."fact_payoffs_official" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."fact_runs_2024_c02f93c0" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."fact_runs_2025_4b5a0cd2" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."fact_runs_2027_68f8cddd" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."ncha_italy" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."ncha_italy_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."prca_api_gb" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."producer_people" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."products" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."program_index" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."saddlebook_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."saddlebook_results" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."sgp_brasil" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."sgp_brasil_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."split_timing" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."split_timing_events" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."urls" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."websites" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."wpra_archive" for all to yalls_publish using (true) with check (true);
create policy yalls_publish_all on raw."wpra_results" for all to yalls_publish using (true) with check (true);

-- check: should return 0
select count(*) as still_off from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind in ('r','p') and not c.relrowsecurity and n.nspname in ('raw','horsegpt_read','barrel_db','prca_db','meta','link');
commit;
