-- Shapes seen on the live data that the first tests lacked. Made-up names.
-- A crowd that shares one last name, inside a list of 60,000 people; every tenth one has a joined spelling.
insert into horsegpt_read.ent_person (slug, name, name_norm, roles, results, money, sources)
  select 's' || i, 'Pat' || i || case when i <= 150 then ' Crowdsample' else ' Filler' || i end,
    'pat' || i || case when i <= 150 then ' crowdsample' else ' filler' || i end, '{rider}', i, i, '{}' from generate_series(1, 60000) i;
insert into horsegpt_read.ent_join (slug, name, main_slug, hub_slug, reason, status, changed_by)
  select 's' || i, 'Pat' || i || ' Crowdsample', 's' || (i - 1), 's' || (i - 1), 'test', 'joined', 'nightly' from generate_series(10, 150, 10) i;
analyze horsegpt_read.ent_person;
analyze horsegpt_read.ent_join;
-- p1: typed by many riders, and one site gave it a sire. p2: only on the pedigree site. p3: a parent. p4: a real name with a sire.
insert into horsegpt_read.ent_horse (slug, name, name_norm, sire_name, offspring, results, sources) values
  ('p1', 'Horse  1', 'horse 1', 'MOCK SIRE', 0, 2625, '{"barrel": ["horse 1"], "allbreed": ["1"]}'),
  ('p2', 'Horse - 1', 'horse 1', 'MOCK SIRE', 0, 0, '{"allbreed": ["2"]}'),
  ('p3', 'Black', 'black', 'MOCK SIRE', 3, 50, '{"barrel": ["black"], "allbreed": ["3"]}'),
  ('p4', 'Mock Horse Dancer', 'mock horse dancer', 'MOCK SIRE', 0, 5, '{"barrel": ["mock horse dancer"], "allbreed": ["4"]}'),
  ('p5', 'Bay', 'bay', 'MOCK SIRE', 0, 0, '{"allbreed": ["5"]}'),
  ('p6', 'Gray', 'gray', 'MOCK SIRE', 0, 90, '{"barrel": ["gray"], "allbreed": ["6"]}');
insert into barrel_db.horses (horse_key, horse_name, results) values
  ('black', 'Black', 50), ('mock horse dancer', 'Mock Horse Dancer', 5), ('bay', 'Bay', 5), ('gray', 'Gray', 90);
insert into horsegpt_read.ent_horse_person select h, 'a01', 'rider', 3, '2020-05-01', '2024-05-01' from unnest(array['p1', 'p4', 'p6']) h;
-- p7 and p8: the parents of Horse 1 and of one real horse
insert into horsegpt_read.ent_horse (slug, name, name_norm, offspring, is_sire, is_dam, results) values
  ('p7', 'Mock Sire', 'mock sire', 2, true, false, 0), ('p8', 'Mock Dam', 'mock dam', 2, false, true, 0);
update horsegpt_read.ent_horse set sire_slug = 'p7', dam_slug = 'p8' where slug in ('p1', 'p4');
