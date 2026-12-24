-- Four more names for z01 (groups.sql), so that group is the bigger one. Made-up people.
insert into horsegpt_read.ent_person (slug, name, name_norm, roles, results, sources)
  select 'y0' || i, 'Zeddie' || i || ' Handpicked', 'zeddie' || i || ' handpicked', '{rider}', i, '{}' from generate_series(2, 5) i;
insert into horsegpt_read.ent_horse (slug, name, name_norm) select 'mz' || i, 'Zed Horse ' || i, 'zed horse ' || i from generate_series(2, 5) i;
insert into horsegpt_read.ent_horse_person select 'mz' || i, p, 'rider' from generate_series(2, 5) i, unnest(array['z01', 'y0' || i]) p;
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
  select 'person', 'y0' || i, 'z01', 'test', 0.5 from generate_series(2, 5) i;
