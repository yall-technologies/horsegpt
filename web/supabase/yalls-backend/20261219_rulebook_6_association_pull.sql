-- Rulebook part 6 (S-D-07-08): pull each association's remaining rulebook into typed lines:
-- incentives, sanctioning bodies and circuits. Add-only. Undo: UNDO_20261219_rulebook.sql
-- Does not change ident.things.kind (S-D-07-09 stays blocked).

create table if not exists rulebook.association_books (
  abbrev text primary key,
  name text not null,
  rulebook_url text not null,
  edition text,
  sanction_note text,
  circuit_note text,
  incentive_note text,
  source_checked date not null default '2026-12-16');

insert into rulebook.association_books (abbrev, name, rulebook_url, edition, sanction_note, circuit_note, incentive_note) values
  ('NBHA', 'National Barrel Horse Association', 'https://nbha.com/official-rulebook/', '2026 season',
   'NBHA rulebook section B: Show sanctioning.', 'NBHA state, Super and World shows.', 'NBHA earned points and payouts.'),
  ('WPRA', 'Women''s Professional Rodeo Association', 'https://wpra.com/?p=4396', '2027',
   'WPRA rodeo rules: entries, payoffs, competition, standings.', 'WPRA bylaws cover circuits.', 'WPRA futurity and derby rules.'),
  ('PRCA', 'Professional Rodeo Cowboys Association', 'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf', '2026',
   'PRCA rodeo entries, drawing and livestock rules.', 'PRCA points and standings.', null),
  ('BBR', 'Better Barrel Races', 'https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf', '2026 World Finals',
   'BBR-sanctioned races run under each race flyer plus World Finals conditions.', null, 'BBR World Finals rules and conditions.'),
  ('BFA', 'Barrel Futurities of America', 'https://nbha.com/official-rulebook/', '2026',
   'BFA futurity events are sanctioned through the futurity association.', null, 'BFA World Championship Futurity enrollment.'),
  ('USTRC', 'United States Team Roping Championships', 'https://www.ustrc.com', '2026',
   'USTRC sanctioned team roping events.', 'USTRC circuit qualification.', null),
  ('WSTR', 'World Series of Team Roping', 'https://wstr.com', '2026',
   'WSTR sanctioned team roping events.', 'WSTR series qualification.', null),
  ('AQHA', 'American Quarter Horse Association', 'https://www.aqha.com/aqha-rulebook', '2027',
   'AQHA Official Handbook: showing, racing and judging.', null, 'AQHA speed event class rules.'),
  ('NHSRA', 'National High School Rodeo Association', 'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf', '2026-2028',
   'NHSRA general rules and contestant qualifications.', 'NHSRA state association path to the national finals.', null)
on conflict (abbrev) do nothing;

create or replace function rulebook.refresh_association_rules() returns jsonb language plpgsql as $$
declare n_rules int := 0; n_pages int := 0;
begin
  insert into rulebook.rules (org_uuid, rule_kind, season_year, title, detail, source_url, origin_table, content_hash)
  select o.thing_uuid, k.kind, 2026, o.abbrev || ' ' || k.kind, k.detail, b.rulebook_url, 'rulebook.association_books',
         md5(concat_ws('|', o.abbrev, k.kind, k.detail, b.rulebook_url))
  from rulebook.association_books b
  join rulebook.orgs o on rulebook.norm(o.abbrev) = rulebook.norm(b.abbrev) and o.merged_into is null
  cross join lateral (values
    ('sanction', b.sanction_note),
    ('circuit', b.circuit_note),
    ('incentive', b.incentive_note)
  ) k(kind, detail)
  where k.detail is not null
  on conflict (program_uuid, org_uuid, content_hash) do update set last_seen = now(), valid_to = null;
  get diagnostics n_rules = row_count;

  insert into rulebook.watch_pages (url, thing_uuid, why)
  select b.rulebook_url, o.thing_uuid, 'association rulebook'
  from rulebook.association_books b
  join rulebook.orgs o on rulebook.norm(o.abbrev) = rulebook.norm(b.abbrev) and o.merged_into is null
  on conflict do nothing;
  get diagnostics n_pages = row_count;

  return jsonb_build_object('association_rule_lines', n_rules, 'watch_pages_added', n_pages);
end $$;
