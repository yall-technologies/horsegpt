-- Made-up people, horses and events for names_test.py. Every name here is invented.
create function public.t_call(p_fn text, p_args text[]) returns json language plpgsql as $f$
declare j json; a text;
begin
  select string_agg(quote_nullable(x), ', ' order by i) into a from unnest(p_args) with ordinality u(x, i);
  execute format('select coalesce(json_agg(t), ''[]'') from public.%I(%s) t', p_fn, a) into j;
  return j;
end $f$;

insert into horsegpt_read.ent_person (slug, name, name_norm, roles, city, state, results, money, horses, sources)
select v.slug, v.name, horsegpt_read.ent_norm(v.name), '{rider}', null, v.state, v.results, v.money, 1,
  jsonb_build_object(split_part(v.src, ':', 1), jsonb_build_array(split_part(v.src, ':', 2)))
from (values
  -- maiden and married name, 12 of the same checks
  ('a01', 'Dana Testerly', 'TX', 900, 5000, 'barrel:dana testerly'),
  ('a02', 'Dana Testerly-Mock', 'TX', 40, 4000, 'prca:777'),
  -- "Last, First" and the same horse
  ('b01', 'Robin Sampleton', null, 50, 100, 'barrel:robin sampleton'),
  ('b02', 'Sampleton, Robin', null, 60, 200, 'barrel:sampleton robin'),
  -- swapped, but no shared horse
  ('c01', 'Casey Mockford', null, 5, 1, 'barrel:casey mockford'),
  ('c02', 'Mockford, Casey', null, 5, 1, 'barrel:mockford casey'),
  -- different middle initials, same horse
  ('d01', 'Lee A Fixture', null, 5, 1, 'barrel:lee a fixture'),
  ('d02', 'Lee B Fixture', null, 5, 1, 'barrel:lee b fixture'),
  -- parent and child on one horse
  ('e01', 'Jo Placard', null, 5, 1, 'barrel:jo placard'),
  ('e02', 'Jo Placard Jr', null, 5, 1, 'barrel:jo placard jr'),
  -- two people in one name
  ('f01', 'Ann & Bo Joiner', null, 0, 0, 'barrel:ann bo joiner'),
  ('f02', 'Ann Joiner', null, 9, 1, 'barrel:ann joiner'),
  ('f03', 'Bo Joiner', null, 8, 1, 'barrel:bo joiner'),
  ('i01', 'Pat Example, Lou Example', null, 2, 1, 'barrel:pat example lou example'),
  ('i02', 'Pat Example', null, 9, 1, 'barrel:pat example'),
  ('l01', 'Ora Twofold Hal Twofold', null, 2, 1, 'barrel:ora twofold hal twofold'),
  ('l02', 'Ora Twofold', null, 9, 1, 'barrel:ora twofold'),
  -- Samantha or Samuel? Same horse, held for a person to check
  ('g01', 'Sam Shortname', null, 5, 1, 'barrel:sam shortname'),
  ('g02', 'Samuel Shortname', null, 5, 1, 'barrel:samuel shortname'),
  -- a result note stuck to the name
  ('h01', 'Kit Marker (Q)', null, 5, 1, 'barrel:kit marker q'),
  ('h02', 'Kit Marker', null, 7, 1, 'barrel:kit marker'),
  -- only 4 of the same checks
  ('j01', 'Dee Fewchecks', 'TX', 9, 1, 'barrel:dee fewchecks'),
  ('j02', 'Dee Other', 'TX', 9, 1, 'prca:888'),
  -- share nothing but "Horse 1"
  ('k01', 'Uma Onlyplace', null, 9, 1, 'barrel:uma onlyplace'),
  ('k02', 'Onlyplace, Uma', null, 9, 1, 'barrel:onlyplace uma')
) v(slug, name, state, results, money, src);

insert into horsegpt_read.ent_horse (slug, name, name_norm, results, sources)
select v.slug, v.name, lower(v.name), 5, jsonb_build_object('barrel', jsonb_build_array(lower(v.name)))
from (values ('m01', 'Made Up Dasher'), ('m02', 'Second Sample Horse'), ('m03', 'Horse 1'), ('m04', 'Third Sample Horse'),
  ('m05', 'Fourth Sample Horse'), ('m06', 'Fifth Sample Horse'), ('m07', 'Colt 45')) v(slug, name);
insert into barrel_db.horses (horse_key, horse_name, results) select h.name_norm, h.name, 5 from horsegpt_read.ent_horse h;

insert into horsegpt_read.ent_horse_person
select v.horse, p.slug, 'rider', 3, '2020-05-01', '2024-05-01'
from (values ('m01', '{b01,b02}'), ('m02', '{d01,d02}'), ('m03', '{k01,k02,a01}'), ('m04', '{e01,e02}'), ('m05', '{g01,g02}'),
  ('m06', '{h01,h02,i01,i02,l01,l02,f01,f02}'), ('m07', '{a01}')) v(horse, people), unnest(v.people::text[]) p(slug);

-- the same checks in PRCA and WPRA records: 12 for one pair, 4 for the other
insert into prca_db.event_codes values ('GB', 'Barrel racing', true);
create temp table t_checks as
select v.who, v.ref, lower(v.who) rider_key, v.ref || i rid, format('2023-%s-10', lpad((i + 1)::text, 2, '0')) dt, 500.25 + i money
from (values ('Dana Testerly', '777', 12), ('Dee Fewchecks', '888', 4)) v(who, ref, n), generate_series(0, v.n - 1) i;
insert into prca_db.rodeos select t.rid, 2023, 'Rodeo ' || t.rid, 'Sampletown', 'TX', t.dt::date, t.dt::date from t_checks t;
insert into prca_db.history_results select 2023, t.rid, 'GB', '1', '1', t.ref || '.0', 'x', 17.1, t.money from t_checks t;
insert into barrel_db.results (source_platform, event_name, event_date, city, state, rider_name, rider_key, horse_name, horse_key, payout, place)
select 'wpra.com', 'Rodeo ' || t.rid, t.dt, 'Sampletown', 'TX', t.who, t.rider_key, 'Horse 1', 'horse 1', t.money, '1' from t_checks t;

-- an event with a number but no name, and more than 500 results
insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, rider_name, rider_key, horse_name, horse_key, place)
select 'NextGen', '55', '2024-02-02', 'Open 4D', 'Dana Testerly', 'dana testerly', 'Colt 45', 'colt 45', i::text from generate_series(1, 700) i;
insert into horsegpt_read.barrel_events values ('55', null, '2024-02-02', null, null, 'NextGen', 700, 0, null),
  ('wpra-circuit-901', 'Mocktown, TX Jackpot', '2024-03-03', 'Mocktown', 'TX', 'WPRA', 1, 0, null);
insert into barrel_db.results (source_platform, source_event_id, event_name, event_date, city, state, class_name, rider_name, rider_key, place)
  values ('WPRA', 'wpra-circuit-901', 'Mocktown, TX Jackpot', '2024-03-03', 'Mocktown', 'TX', 'Finals', 'Cy Circuitman', 'cy circuitman', '1');
insert into raw.events values
  ('55', 'NextGen', 'Winter Sample Race', 'Sample Arena', 'Sampletown', 'TX', '2024-02-02', 'Mock Producers', '1');

-- one WPRA town and date with two events: only the class tells them apart
insert into raw.wpra_results values ('901', 'Mocktown, TX 03/03/2024 Jackpot', '2024-03-03', 'Open 4D (Barrels)'),
  ('902', 'Mocktown, TX 03/03/2024 Jackpot', '2024-03-03', 'Breakaway');
insert into barrel_db.results (source_platform, event_name, event_date, city, state, class_name, rider_name, rider_key, place)
select 'wpra.com', w.rodeo_label, w.start_date, 'Mocktown', 'TX', w.class_name, v.who, lower(v.who), '1'
from raw.wpra_results w join (values ('901', 'Dee Fewchecks'), ('902', 'Uma Onlyplace')) v(id, who) on v.id = w.wpra_rodeo_id;
