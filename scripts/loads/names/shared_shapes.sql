-- Barn names many horses share, for shared_horses_test.py. Every name here is invented.
insert into horsegpt_read.ent_person (slug, name, name_norm, roles, results, money, sources)
  select 'r' || lpad(i::text, 2, '0'), 'Rider' || i || ' Barnsample', 'rider' || i || ' barnsample', '{rider}', 5, 5,
    jsonb_build_object('barrel', jsonb_build_array('rider' || i || ' barnsample')) from generate_series(1, 30) i;
insert into horsegpt_read.ent_join (slug, name, main_slug, hub_slug, reason, status, changed_by)
  values ('r06', 'Rider6 Barnsample', 'r05', 'r05', 'test', 'joined', 'nightly');
insert into barrel_db.results (source_platform, event_date, state, rider_name, rider_key, horse_name, horse_key, horse_reg_no, payout, place, source_event_id, class_name)
select 'MOCK', '2024-06-' || lpad(g::text, 2, '0'), 'TX', 'Rider' || i || ' Barnsample', 'rider' || i || ' barnsample', v.name, lower(v.name), v.reg, 100, '1', '77', 'Open'
from (values ('Mockcash', 1, 6, 2, null), ('Mockcash', 7, 8, 2, 'X123456'), ('Mockcash', 9, 9, 2, '0000000'),  -- riders 5+6 are one person; 7+8 share a number
  ('Mocknumbered', 1, 4, 2, 'Y777123'),              -- one word, one number: one horse
  ('Mockregisteredrunon', 1, 3, 2, null),            -- run-together registered name
  ('Mock Little Fella', 1, 12, 2, null),             -- longer name, many riders, few runs each
  ('Mock Busy Champion', 1, 12, 9, null),            -- many riders but many runs each: one well-used horse
  ('Mockperola', 1, 4, 2, null), ('Mockprola', 3, 3, 1, null),       -- one page, two spellings: only the first is shared
  ('Mocknorider', 1, 4, 2, null),                    -- and one run below with no rider typed in
  ('8mockball', 1, 3, 2, null),                      -- its page spells the name another way
  ('Mock Two Riders', 1, 2, 2, null)) v(name, a, b, runs, reg), generate_series(v.a, v.b) i, generate_series(1, v.runs) g;
insert into barrel_db.results (source_platform, event_date, horse_name, horse_key, payout, place, source_event_id, class_name)
  values ('MOCK', '2024-06-09', 'Mocknorider', 'mocknorider', 100, '1', '77', 'Open');
update barrel_db.results set sire = 'Mock Stud', owner = rider_name where horse_key = 'mockcash';
insert into barrel_db.horses (horse_key, horse_name, results, riders)
  select horse_key, max(horse_name), count(*), count(distinct rider_key) from barrel_db.results where source_platform = 'MOCK' group by 1;
insert into horsegpt_read.ent_horse (slug, name, name_norm, results, money, sales, offspring, sources)
  select left(md5('barrel:' || horse_key), 12), horse_name, horse_key, results, 100 * results, 0, 0, jsonb_build_object('barrel', jsonb_build_array(horse_key))
  from barrel_db.horses where horse_key like '%mock%';
update horsegpt_read.ent_horse set name = '8 Mock Ball', name_norm = '8 mock ball' where name_norm = '8mockball';
delete from horsegpt_read.ent_horse where name_norm = 'mockprola';
update horsegpt_read.ent_horse set results = 9, money = 900, sources = '{"barrel": ["mockperola", "mockprola"]}' where name_norm = 'mockperola';
insert into horsegpt_read.ent_horse_person select h.slug, p.slug, 'rider', count(*), min(r.event_date)::date, max(r.event_date)::date
  from barrel_db.results r join horsegpt_read.ent_horse h on h.name_norm = r.horse_key join horsegpt_read.ent_person p on p.name_norm = r.rider_key where r.source_platform = 'MOCK' group by 1, 2;
-- one of the shared names is also a real horse in another source, with its own results, sire and owner
insert into equine_db.horses (id, name, name_norm) values (501, 'Mockcash', 'mockcash');
insert into equine_db.events (id, name, start_date, year) values (601, 'Mock Show', '2021-01-01', 2021);
insert into equine_db.results (horse_id, event_id, discipline_id, payout) values (501, 601, 'mock', 40), (501, 601, 'mock', 60);
update horsegpt_read.ent_horse set sources = sources || '{"equine": ["501"]}', sire_name = 'MOCK SIRE' where name_norm = 'mockcash';
insert into horsegpt_read.ent_horse_person select slug, 'r30', 'owner', 1, null, null from horsegpt_read.ent_horse where name_norm = 'mockcash';
insert into horsegpt_read.barrel_events values ('77', 'Mock Jackpot', '2024-06-01', null, 'TX', 'MOCK', 1, 0, null);
