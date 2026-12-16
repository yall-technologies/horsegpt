-- UNDO for 20261216h_horsegpt_entities.sql : removes only the entity layer (ent_* tables, entity functions, ent_ helper functions).
-- Does not touch barrel_db, equine_db, prca_db, roping_db, raw or any other horsegpt_read table.
drop function if exists public.horsegpt_entity_search(text,text,text,int);
drop function if exists public.horsegpt_entity_horse(text,text);
drop function if exists public.horsegpt_entity_offspring(text,text,int);
drop function if exists public.horsegpt_entity_horse_people(text,text);
drop function if exists public.horsegpt_entity_sales(text,text);
drop function if exists public.horsegpt_entity_person(text,text);
drop function if exists public.horsegpt_entity_person_horses(text,text,int);
drop function if exists public.horsegpt_entity_stats(text);
drop table if exists horsegpt_read.ent_horse_person, horsegpt_read.ent_sale, horsegpt_read.ent_stats,
                     horsegpt_read.ent_horse, horsegpt_read.ent_person cascade;
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname='horsegpt_read' and tablename like 'ent\_stg\_%' loop
    execute format('drop table if exists horsegpt_read.%I', r.tablename); end loop; end $$;
drop function if exists horsegpt_read.ent_norm(text), horsegpt_read.ent_pname(text), horsegpt_read.ent_year(text), horsegpt_read.ent_sex(text),
  horsegpt_read.ent_disp(text), horsegpt_read.ent_num(text), horsegpt_read.ent_state(text), horsegpt_read.ent_city(text),
  horsegpt_read.ent_okname(text), horsegpt_read.ent_rk(text), horsegpt_read.ent_srank(text);
