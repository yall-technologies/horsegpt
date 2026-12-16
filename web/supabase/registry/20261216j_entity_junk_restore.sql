-- HorseGPT: put back archived names that the tightened rules (20261216j_entity_junk_rules.sql, v2) say are real
-- (year-prefixed sale names like "2024-Memento", people with extra spaces like "Cheryl   Mason", "*Casey Mathis",
-- people with a season tag like "... 2425"). Their links and sales come back too. Run after the rules file.
set statement_timeout = 0;
begin;
create temp table r on commit drop as
  select a.tbl, a.slug from horsegpt_read.ent_archive a
  where (a.tbl = 'ent_horse' and horsegpt_read.ent_junk_horse_rule(a.name) is null)
     or (a.tbl = 'ent_person' and horsegpt_read.ent_junk_person_rule(a.name) is null);
insert into horsegpt_read.ent_horse select (jsonb_populate_record(null::horsegpt_read.ent_horse, a.row_data)).*
  from horsegpt_read.ent_archive a join r using (tbl, slug) where a.tbl = 'ent_horse' on conflict do nothing;
insert into horsegpt_read.ent_person select (jsonb_populate_record(null::horsegpt_read.ent_person, a.row_data)).*
  from horsegpt_read.ent_archive a join r using (tbl, slug) where a.tbl = 'ent_person' on conflict do nothing;
-- links/sales whose horse AND person both exist again
insert into horsegpt_read.ent_horse_person select (jsonb_populate_record(null::horsegpt_read.ent_horse_person, a.row_data)).*
  from horsegpt_read.ent_archive a where a.tbl = 'ent_horse_person' and a.slug in (select slug from r)
   and exists (select 1 from horsegpt_read.ent_horse h where h.slug = a.row_data->>'horse_slug')
   and exists (select 1 from horsegpt_read.ent_person p where p.slug = a.row_data->>'person_slug');
insert into horsegpt_read.ent_sale select (jsonb_populate_record(null::horsegpt_read.ent_sale, a.row_data)).*
  from horsegpt_read.ent_archive a where a.tbl = 'ent_sale' and a.slug in (select slug from r where tbl = 'ent_horse');
delete from horsegpt_read.ent_archive a where a.slug in (select slug from r)
  and (a.tbl in ('ent_horse','ent_person','ent_sale')
       or (a.tbl = 'ent_horse_person' and exists (select 1 from horsegpt_read.ent_horse h where h.slug = a.row_data->>'horse_slug')
                                     and exists (select 1 from horsegpt_read.ent_person p where p.slug = a.row_data->>'person_slug')));
select tbl, count(*) restored from r group by 1;
select horsegpt_read.ent_refresh_stats();
commit;
select tbl, rule, count(*) from horsegpt_read.ent_archive group by 1,2 order by 1,3 desc;
select kind, total from horsegpt_read.ent_stats where kind in ('horses','people','stallions','mares','archived_horses','archived_people') order by kind;
