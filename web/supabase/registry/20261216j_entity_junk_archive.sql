-- HorseGPT: archive junk names out of horse and person pages + search (yalls-backend, 2026-12-16).
-- Run AFTER 20261216j_entity_junk_rules.sql, and again after every rebuild of 20261216h_horsegpt_entities.sql
-- (slugs are stable, so the archive keeps working across rebuilds).
-- Archive, don't delete: every row taken out of ent_horse / ent_person / ent_horse_person / ent_sale is copied whole
-- (as jsonb) into horsegpt_read.ent_archive first, with the rule that caught it. Nothing in barrel_db, equine_db,
-- prca_db, roping_db or raw is touched.
-- UNDO (puts every archived row back):
--   insert into horsegpt_read.ent_horse select (jsonb_populate_record(null::horsegpt_read.ent_horse, row_data)).* from horsegpt_read.ent_archive where tbl='ent_horse' on conflict do nothing;
--   insert into horsegpt_read.ent_person select (jsonb_populate_record(null::horsegpt_read.ent_person, row_data)).* from horsegpt_read.ent_archive where tbl='ent_person' on conflict do nothing;
--   insert into horsegpt_read.ent_horse_person select (jsonb_populate_record(null::horsegpt_read.ent_horse_person, row_data)).* from horsegpt_read.ent_archive where tbl='ent_horse_person';
--   insert into horsegpt_read.ent_sale select (jsonb_populate_record(null::horsegpt_read.ent_sale, row_data)).* from horsegpt_read.ent_archive where tbl='ent_sale';
--   delete from horsegpt_read.ent_archive;  -- then: select horsegpt_read.ent_refresh_stats();
set statement_timeout = 0;
begin;

create table if not exists horsegpt_read.ent_archive (
  id bigserial primary key,
  tbl text not null check (tbl in ('ent_horse','ent_person','ent_horse_person','ent_sale')),
  slug text not null,
  name text,
  rule text not null,
  row_data jsonb not null,
  archived_at timestamptz not null default now()
);
create index if not exists ent_archive_slug_idx on horsegpt_read.ent_archive (slug);
revoke all on horsegpt_read.ent_archive from anon, authenticated;

-- Keep-list: names a person has checked and said are real (wins over every rule).
create table if not exists horsegpt_read.ent_keep (kind text not null check (kind in ('horse','person')), slug text not null,
  note text, added_at timestamptz not null default now(), primary key (kind, slug));
revoke all on horsegpt_read.ent_keep from anon, authenticated;

create temp table j_h on commit drop as
  select h.slug, h.name, horsegpt_read.ent_junk_horse_rule(h.name) rule from horsegpt_read.ent_horse h
  where horsegpt_read.ent_junk_horse_rule(h.name) is not null
    and not exists (select 1 from horsegpt_read.ent_keep k where k.kind='horse' and k.slug=h.slug);
create temp table j_p on commit drop as
  select p.slug, p.name, horsegpt_read.ent_junk_person_rule(p.name) rule from horsegpt_read.ent_person p
  where horsegpt_read.ent_junk_person_rule(p.name) is not null
    and not exists (select 1 from horsegpt_read.ent_keep k where k.kind='person' and k.slug=p.slug);

insert into horsegpt_read.ent_archive (tbl, slug, name, rule, row_data)
  select 'ent_horse_person', l.horse_slug, null, 'link to archived horse', to_jsonb(l) from horsegpt_read.ent_horse_person l join j_h on j_h.slug = l.horse_slug
  union all
  select 'ent_horse_person', l.person_slug, null, 'link to archived person', to_jsonb(l) from horsegpt_read.ent_horse_person l join j_p on j_p.slug = l.person_slug
    where not exists (select 1 from j_h where j_h.slug = l.horse_slug)
  union all
  select 'ent_sale', s.horse_slug, s.sale_name, 'sale of archived horse', to_jsonb(s) from horsegpt_read.ent_sale s join j_h on j_h.slug = s.horse_slug
  union all
  select 'ent_horse', h.slug, h.name, j_h.rule, to_jsonb(h) from horsegpt_read.ent_horse h join j_h using (slug)
  union all
  select 'ent_person', p.slug, p.name, j_p.rule, to_jsonb(p) from horsegpt_read.ent_person p join j_p using (slug);

delete from horsegpt_read.ent_horse_person l using j_h where l.horse_slug = j_h.slug;
delete from horsegpt_read.ent_horse_person l using j_p where l.person_slug = j_p.slug;
delete from horsegpt_read.ent_sale s using j_h where s.horse_slug = j_h.slug;
delete from horsegpt_read.ent_horse h using j_h where h.slug = j_h.slug;
delete from horsegpt_read.ent_person p using j_p where p.slug = j_p.slug;

-- counts for proof
create or replace function horsegpt_read.ent_refresh_stats() returns void language plpgsql set search_path to '' as $f$
begin
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse) where kind = 'horses';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse where is_sire or sex = 'stallion') where kind = 'stallions';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse where is_dam or sex = 'mare') where kind = 'mares';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person) where kind = 'people';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where roles && array['rider','roper']) where kind = 'riders';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where 'breeder' = any(roles)) where kind = 'breeders';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where roles && array['owner','stallion_owner']) where kind = 'owners';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse_person) where kind = 'links';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_sale) where kind = 'sales';
  delete from horsegpt_read.ent_stats where kind in ('archived_horses','archived_people');
  insert into horsegpt_read.ent_stats (kind, total)
    select 'archived_horses', count(*) from horsegpt_read.ent_archive where tbl = 'ent_horse'
    union all select 'archived_people', count(*) from horsegpt_read.ent_archive where tbl = 'ent_person';
end $f$;
select horsegpt_read.ent_refresh_stats();
commit;

select tbl, rule, count(*) from horsegpt_read.ent_archive group by 1,2 order by 1,3 desc;
select kind, total from horsegpt_read.ent_stats order by kind;
