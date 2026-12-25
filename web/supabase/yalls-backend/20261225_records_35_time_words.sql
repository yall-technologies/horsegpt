-- What a sheet writes in the time column instead of a time, or beside it, was never read. So:
--   Brazil's no times ("sat", sem aproveitamento tecnico, in the CBH's own rule book) and no shows ("nc", nao compareceu) stood on the pages with a place
--     they never won: the site numbers every line of its list, the runs without a time after the last one with a time;
--   a broken run typed "nt15.234" counted as a time of 15.234 seconds, a best time too;
--   about 3,700 horses with "SCR", "scratch" or "NS" for a time counted as runs;
--   the rest of the no times said "Ran".
-- records.time_words lists the words and what each means. A no time now says "No time", a broken pattern too, a disqualified run "DQ": they stay runs.
-- A horse that never ran says "Out" and is no run. A line whose place was won keeps it, as in records_29 and 30; list_place_on names the sites where the
-- number beside the word is only the line's position. The rider's and the horse's page also show the go-round now, as the show's page does.
-- Left as they are, because nobody has said what they mean: TO, N/A, N/Q, NOAVG, "awaiting result", "check-in not recorded".
-- Changes no result row. Runs after 20261225_records_34_wpra_times.sql, inside one transaction. Undo: UNDO_20261225_records_35_time_words.sql.
set local statement_timeout = 0;

create table records.time_words (
  word text primary key check (word ~ '^[a-z]+$'), ran boolean not null, code text references records.did_not_count (division), only_on text[], list_place_on text[] not null default '{}', note text not null,
  at timestamptz not null default now(), check (ran = (code is not null)));
comment on table records.time_words is 'What a sheet writes in the time column, letters only and in small letters. ran: it is a run without a time, and code says which kind (records.did_not_count); else the horse never ran. only_on: the sites where the word means this. list_place_on: the sites where the place beside it is only the position in the list.';
insert into records.time_words (word, ran, code, only_on, list_place_on, note) values
  ('sat', true, 'NT', '{"SGP Brasil"}', '{"SGP Brasil"}', 'sem aproveitamento tecnico: CBH, Regulamento de Tres Tambores 2026'),
  ('nc', false, null, '{"SGP Brasil"}', '{"SGP Brasil"}', 'nao compareceu: did not appear'),
  ('nt', true, 'NT', null, '{BFA,SGP}', 'no time; a clock beside it is the clock of a run that did not count'),
  ('notime', true, 'NT', null, '{}', 'no time'),
  ('ntbp', true, 'BP', null, '{}', 'no time, broken pattern'), ('bpnt', true, 'BP', null, '{}', 'the same'),
  ('bp', true, 'BP', null, '{}', 'broken pattern'), ('broken', true, 'BP', null, '{}', 'broken pattern'),
  ('dq', true, 'DQ', null, '{}', 'disqualified'),
  ('scr', false, null, null, '{}', 'scratched'), ('scratch', false, null, null, '{}', 'scratched'), ('scratched', false, null, null, '{}', 'scratched'),
  ('ntscratch', false, null, null, '{}', 'scratched, listed under the no times'), ('ntscr', false, null, null, '{}', 'the same'),
  ('drawout', false, null, null, '{}', 'drew out'), ('vetout', false, null, null, '{}', 'out on a vet''s word'), ('medout', false, null, null, '{}', 'out for a medical reason'),
  ('refund', false, null, null, '{}', 'the entry was paid back'), ('sratch', false, null, null, '{}', 'scratch, misspelled'),
  ('ns', false, null, null, '{}', 'no show'), ('noshow', false, null, null, '{}', 'no show');
alter table records.time_words enable row level security;
revoke all on records.time_words from public, anon, authenticated;

create function horsegpt_read.time_word_code(p_platform text, p_time_raw text) returns text language sql stable security definer set search_path to '' as $f$
  select w.code from records.time_words w where w.word = regexp_replace(lower(p_time_raw), '[^a-z]', '', 'g') and (w.only_on is null or p_platform = any (w.only_on)) $f$;
comment on function horsegpt_read.time_word_code(text, text) is 'The code records.did_not_count knows a run without a time by, read from the time column.';
revoke all on function horsegpt_read.time_word_code(text, text) from public, anon, authenticated;

-- for this undo and the later ones: pages the page job made since a moment, for names that have no run
create function records.drop_new_pages(p_since timestamptz) returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  drop table if exists pg_temp.empty_page;
  create temp table empty_page on commit drop as select c.kind, c.slug from records.page_changes c
    left join horsegpt_read.ent_person p on c.kind = 'rider' and p.slug = c.slug left join horsegpt_read.ent_horse h on c.kind = 'horse' and h.slug = c.slug
    where c.made and c.at >= p_since and not exists (select 1 from records.name_runs n where n.kind = c.kind and coalesce(p.sources, h.sources) -> 'barrel' ? n.name_key)
      and not exists (select 1 from horsegpt_read.ent_join j where c.slug in (j.slug, j.main_slug, j.hub_slug, j.own_main));
  delete from horsegpt_read.ent_horse_person l using pg_temp.empty_page e where (e.kind = 'rider' and l.person_slug = e.slug) or (e.kind = 'horse' and l.horse_slug = e.slug);
  delete from records.page_links l using pg_temp.empty_page e where (e.kind = 'rider' and l.person_slug = e.slug) or (e.kind = 'horse' and l.horse_slug = e.slug);
  delete from horsegpt_read.ent_person p using pg_temp.empty_page e where e.kind = 'rider' and p.slug = e.slug;
  delete from horsegpt_read.ent_horse h using pg_temp.empty_page e where e.kind = 'horse' and h.slug = e.slug;
  delete from records.page_names n using pg_temp.empty_page e where (n.kind, n.slug) = (e.kind, e.slug);
  delete from records.page_changes c using pg_temp.empty_page e where (c.kind, c.slug) = (e.kind, e.slug);
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function records.drop_new_pages(timestamptz) from public, anon, authenticated;

-- the names whose runs it moves
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r
  join records.time_words w on w.word = regexp_replace(lower(r.time_raw), '[^a-z]', '', 'g') and (w.only_on is null or r.source_platform = any (w.only_on))
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.time_raw ~ '[A-Za-z]' and r.dup_reason is null and k.k <> '' and (not w.ran or r.run_type = 'draw');

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); e text[]; f text;
begin
  insert into records.fn_before (fn, body) values ('35 view barrel_db.results_money', v);
  foreach e slice 1 in array array[
    ['            results.place,', '            case when results.source_platform = any (tw.list_place_on) then null else results.place end as place,'],
    ['(lt.run_uuid IS NOT NULL) AS low_time', '(lt.run_uuid IS NOT NULL) AS low_time, tw.ran as word_ran'],
    ['lt.is_on)))' || E'\n', E'lt.is_on))\n             left join records.time_words tw on tw.word = regexp_replace(lower(results.time_raw), ''[^a-z]'', '''', ''g'')'
      || E' and (tw.only_on is null or results.source_platform = any (tw.only_on)))\n'],
    ['WHEN ((nr.division IS NOT NULL) AND', 'WHEN ((nr.division IS NOT NULL OR x.word_ran IS FALSE) AND'],
    ['WHEN ((x.run_type = ''draw''::text) AND', 'WHEN ((x.run_type = ''draw''::text) AND x.word_ran IS NULL AND']] loop
    if length(v) - length(replace(v, e[1], '')) <> length(e[1]) then raise exception 'results_money is not the view this file knows: %', e[1]; end if;
    v := replace(v, e[1], e[2]);
  end loop;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || v;
  foreach f in array array['public.horsegpt_event_runs(text,text,text,integer,integer)', 'public.horsegpt_results_for(text,text,text,text,integer,integer)'] loop
    perform records.edit_fn(f, array[
      ['w where w.division = upper(btrim(r.division))) then null', 'w where w.division = coalesce(horsegpt_read.time_word_code(r.source_platform, r.time_raw), upper(btrim(r.division)))) then null'],
      ['(select w.says from records.did_not_count w where w.division = upper(btrim(r.division)))',
        '(select w.says from records.did_not_count w where w.division = coalesce(horsegpt_read.time_word_code(r.source_platform, r.time_raw), upper(btrim(r.division))))']]
      || case when f like '%results_for%' then array[['coalesce(r.sport, ''Barrel racing''), null::text,', 'coalesce(r.sport, ''Barrel racing''), r.go_round,']] else '{}'::text[] end, '35');
  end loop;
end $do$;

-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.recount_touched();
select records.read_classes();
select horsegpt_read.names_events();
