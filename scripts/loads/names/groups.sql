-- Two groups for decisions_test.py. Made-up people: q00 is proven with q01, q02 and q03; z01 only with y01; q03 and z01 share no proof.
insert into horsegpt_read.ent_person (slug, name, name_norm, roles, state, results, money, horses, sources)
select s, n, horsegpt_read.ent_norm(n), '{rider}', st, r, 1, 1, jsonb_build_object('barrel', jsonb_build_array(lower(n)))
from (values ('q00', 'Quill Hubsample', 'TX', 90), ('q01', 'Quilla Hubsample', 'TX', 9), ('q02', 'Quilly Hubsample', 'TX', 8),
  ('q03', 'Quillen Hubsample', 'TX', 7), ('z01', 'Zed Handpicked', null, 6), ('y01', 'Zeddie Handpicked', null, 5)) v(s, n, st, r);
insert into horsegpt_read.ent_horse (slug, name, name_norm, results) select 'mq' || i, 'Group Horse ' || i, 'group horse ' || i, 5
from generate_series(1, 5) i;
insert into horsegpt_read.ent_horse_person select h, p, 'rider', 3, '2020-05-01', '2024-05-01'
from (values ('mq1', 'q00'), ('mq1', 'q01'), ('mq2', 'q00'), ('mq2', 'q02'), ('mq3', 'q00'), ('mq3', 'q03'), ('mq4', 'z01'), ('mq4', 'y01')) v(h, p);
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
values ('person', 'q00', 'q01', 'test', 0.5), ('person', 'q00', 'q02', 'test', 0.5), ('person', 'q00', 'q03', 'test', 0.5),
  ('person', 'y01', 'z01', 'test', 0.5), ('person', 'q03', 'z01', 'Picked by hand', 0.5) on conflict do nothing;
update pipeline.settings set value = 100 where key = 'names_drop_stop_pct';
-- contacts on file, in the state they were filed under
insert into horsegpt_read.claim_contacts values ('quillen hubsample', 'TX', '5550100123', 'q@example.test', 'test', '1'),
  ('quilla hubsample', 'NM', '5550100999', null, 'test', '2');
