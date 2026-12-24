-- What the live look of Dec 24 still showed: "Horse Not Licensed 1" and "Horse 1 Mls" as horses, and people called "Horse 1" or "Rider
-- Designated". A name on these lists is an office's note, not a horse or a person: it gets no page, no search line and no link. The results
-- keep the words the source printed for a rider. No row is deleted; is_on = false on a name or a word brings its pages back.
-- "Horse 1 Keller" and the like stay for the name check: the last word may be a real name. Runs after file 15, before or
-- after file 16, inside one transaction (psql --single-transaction).
set local statement_timeout = 0;

create table if not exists horsegpt_read.ent_no_person (
  name_norm text primary key, slugs text[] not null default '{}', runs integer not null default 0, is_on boolean not null default true, note text,
  row_uuid uuid not null default gen_random_uuid() unique);
comment on table horsegpt_read.ent_no_person is 'Rider and owner names that are an office note, such as Rider Designated. is_on = false treats the name as a person again.';
alter table horsegpt_read.ent_no_person enable row level security;
revoke all on horsegpt_read.ent_no_person from public, anon, authenticated;

-- each edit made here, so the undo can take back these lines and leave the edits of files 15 and 16 alone
create table if not exists horsegpt_read.ent_fn_line (n integer generated always as identity primary key, fn text not null, old_text text not null, new_text text not null,
  row_uuid uuid not null default gen_random_uuid() unique);
alter table horsegpt_read.ent_fn_line enable row level security;
revoke all on horsegpt_read.ent_fn_line from public, anon, authenticated;

alter table horsegpt_read.ent_word drop constraint ent_word_list_check;
alter table horsegpt_read.ent_word add constraint ent_word_list_check
  check (list in ('placeholder_horse', 'name_marker', 'business', 'shared_nick', 'not_a_horse', 'not_a_person'));
insert into horsegpt_read.ent_word (list, word, note) values
  ('not_a_horse', '(1 )?horse not licensed( [0-9]{1,3})?', 'the show office had no license for the horse'),
  ('not_a_horse', 'no entries( [0-9]{1,3})?', 'a class nobody entered'),
  ('not_a_horse', 'owners? name|horses? name( in full| not listed)?|(need|no) horse name|(unknown|unnamed) horse', 'a form label'),
  ('not_a_horse', 'scratch [0-9]{1,3}', 'a scratched run'),
  ('not_a_horse', 'horse [0-9]{1,3} ([a-z]{1,3}|[0-9]+|x [0-9]+|see office|need( a)? name.*)', 'Horse 1 Mls, horse 1.1, Horse 1 (see office)'),
  ('not_a_person', 'horse [0-9]{1,3}', 'a horse number in the rider column'),
  ('not_a_person', 'rider (designated|name|[0-9]{1,3})', null),
  ('not_a_person', 'unknown (pro|rider|owner|person|exhibitor)', null),
  ('not_a_person', 'no (exhibitor listed|owner information provided)', null),
  ('not_a_person', 'open entry|not named|test( [0-9]{1,2})?|scratch [0-9]{1,3}', null)
on conflict (list, word) do nothing;

create or replace function horsegpt_read.names_no_person(p_name text) returns boolean language sql stable set search_path to '' as $f$
  select case when p_name is null or length(p_name) > 40 then false
    else exists (select 1 from horsegpt_read.ent_no_person p where p.is_on and p.name_norm = horsegpt_read.ent_norm(p_name)) end $f$;

-- both lists again, every night: called by names_placeholders()
create or replace function horsegpt_read.names_notes() returns void language plpgsql security definer set search_path to '' as $f$
declare h text := '^(' || horsegpt_read.names_words('not_a_horse') || ')$'; p text := '^(' || horsegpt_read.names_words('not_a_person') || ')$';
begin
  insert into horsegpt_read.ent_placeholder as x (name_norm, slugs, runs)
  select e.name_norm, array_agg(e.slug order by e.slug), sum(coalesce(e.results, 0))::int from horsegpt_read.ent_horse e
  where e.name_norm ~ h and e.offspring = 0 and e.sire_name is null group by 1
  on conflict (name_norm) do update set slugs = array(select distinct s from unnest(x.slugs || excluded.slugs) s order by s), runs = greatest(x.runs, excluded.runs);
  insert into horsegpt_read.ent_no_person as x (name_norm, slugs, runs)
  select e.name_norm, array_agg(e.slug order by e.slug), sum(coalesce(e.results, 0))::int from horsegpt_read.ent_person e where e.name_norm ~ p group by 1
  on conflict (name_norm) do update set slugs = excluded.slugs, runs = excluded.runs where (x.slugs, x.runs) is distinct from (excluded.slugs, excluded.runs);
  delete from horsegpt_read.ent_no_person x where x.name_norm !~ p and x.is_on and x.note is null;
end $f$;
revoke all on function horsegpt_read.names_no_person(text), horsegpt_read.names_notes() from public, anon, authenticated;

do $do$
declare e text[]; res text := 'public.horsegpt_results_for(text,text,text,text,integer,integer)'; ev text := 'public.horsegpt_event_results(text,text,text)';
  fnd text := 'public.horsegpt_results_find(text,text)'; sea text := 'public.horsegpt_entity_search(text,text,text,integer,integer)'; plc text := 'horsegpt_read.names_placeholders()';
  hid text := 'exists (select 1 from horsegpt_read.ent_no_person np where np.is_on and ';
  eq_old text := 'coalesce(h.name, r.horse_name_raw), r.horse_id::text, coalesce(p.display_name, r.rider_name_raw), r.rider_id::text';
  eq_new text := 'case when not horsegpt_read.names_no_horse(coalesce(h.name, r.horse_name_raw)) then coalesce(h.name, r.horse_name_raw) end,'
    || E'\n      case when not horsegpt_read.names_no_horse(coalesce(h.name, r.horse_name_raw)) then r.horse_id::text end, coalesce(p.display_name, r.rider_name_raw),'
    || E'\n      case when not horsegpt_read.names_no_person(coalesce(p.display_name, r.rider_name_raw)) then r.rider_id::text end';
begin
  foreach e slice 1 in array array[
    [plc, 'where p.name_norm !~ pat and', 'where p.name_norm !~ pat and p.name_norm !~ (''^('' || horsegpt_read.names_words(''not_a_horse'') || '')$'') and'],
    [plc, E'  return n;\n', E'  perform horsegpt_read.names_notes();\n  return n;\n'],
    ['horsegpt_read.names_no_horse(text)', 'length(p_key) > 16', 'length(p_key) > 40'],
    [res, eq_old, eq_new], [ev, eq_old, eq_new],
    [res, 'r.rider_name, r.rider_key, r.sire', 'r.rider_name, case when not horsegpt_read.names_no_person(r.rider_name) then r.rider_key end, r.sire'],
    [ev, 'end, r.rider_name, r.rider_key,', 'end, r.rider_name, case when not horsegpt_read.names_no_person(r.rider_name) then r.rider_key end,'],
    ['public.horsegpt_entity_person(text,text)', 'where m.slug = horsegpt_read.names_main(p_slug)', 'where m.slug = horsegpt_read.names_main(p_slug) and not ' || hid || 'm.slug = any (np.slugs))'],
    ['public.horsegpt_entity_horse_people(text,text)', 'where true group by', 'where not ' || hid || 'p.slug = any (np.slugs)) group by'],
    [sea, 'where true %s %s order by 2 desc', 'where not ' || hid || 'np.name_norm = p.name_norm and p.slug = any (np.slugs)) %s %s order by 2 desc'],
    -- Find results, the racing page and the chat look names up here
    [fnd, 'where h.name_norm like q || ''%'' and h.merged_into is null', 'where h.name_norm like q || ''%'' and not horsegpt_read.names_no_horse(h.name) and h.merged_into is null'],
    [fnd, 'where p.name_norm like q || ''%'' and p.merged_into is null', 'where p.name_norm like q || ''%'' and not horsegpt_read.names_no_person(p.display_name) and p.merged_into is null'],
    [fnd, 'where b.rider_key like q || ''%'' order', 'where b.rider_key like q || ''%'' and not horsegpt_read.names_no_person(b.rider_name) order'],
    -- the offspring number in search leaves out hidden pages, as the horse's own page does
    [sea, 'then h.offspring||'' offspring'' end', 'then nullif(h.offspring - (select count(*) from horsegpt_read.ent_placeholder x join horsegpt_read.ent_horse c on c.slug = any (x.slugs)'
      || E'\n                    and c.name_norm = x.name_norm where x.is_on and h.slug in (c.sire_slug, c.dam_slug)), 0)||'' offspring'' end']
  ] loop
    if position(e[3] in pg_get_functiondef(e[1]::regprocedure)) = 0 then
      perform horsegpt_read.names_edit(e[1], e[2], e[3]);
      insert into horsegpt_read.ent_fn_line (fn, old_text, new_text) values (e[1], e[2], e[3]);
    end if;
  end loop;
  perform horsegpt_read.names_placeholders();
  perform horsegpt_read.names_horses(); -- a note split by rider in file 15 goes back to one page, which is hidden
end $do$;
