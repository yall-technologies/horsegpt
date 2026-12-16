-- 20261216h_horsegpt_entities.sql
-- HorseGPT entity layer: horsegpt_read.ent_* tables + public.horsegpt_entity_* functions.
-- Rerunnable (drops and rebuilds ent_* and entity functions). Reads base tables only; never writes them.
-- Run on the owner's Mac:  ~/roping_load/pg.sh -v ON_ERROR_STOP=1 -f 20261216h_horsegpt_entities.sql
set statement_timeout = 0;
set lock_timeout = 0;

create schema if not exists horsegpt_read;

-- ============================================================ 0. drop previous build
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

-- ============================================================ 1. helper functions
create or replace function horsegpt_read.ent_norm(t text) returns text language sql immutable parallel safe as $$
  select nullif(btrim(regexp_replace(regexp_replace(
    translate(lower(coalesce(t,'')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'),
    '[^a-z0-9]+',' ','g'),'\s+',' ','g')),'') $$;

create or replace function horsegpt_read.ent_pname(t text) returns text language sql immutable parallel safe as $$
  select case when horsegpt_read.ent_norm(t) is null
              or horsegpt_read.ent_norm(t) in ('unknown','unk','none','na','n a','nr','unnamed','no name','unregistered','tbd','unknown sire','unknown dam','not listed')
         then null else btrim(t) end $$;

create or replace function horsegpt_read.ent_year(t text) returns int language sql immutable parallel safe as $$
  select case when t ~ '^\s*(19|20)\d\d' and substring(btrim(t) from 1 for 4)::int <= 2027 then substring(btrim(t) from 1 for 4)::int end $$;

create or replace function horsegpt_read.ent_sex(t text) returns text language sql immutable parallel safe as $$
  select case lower(btrim(coalesce(t,'')))
    when 'f' then 'mare' when 'f.' then 'mare' when 'female' then 'mare' when 'mare' then 'mare' when 'filly' then 'mare'
    when 'broodmare' then 'mare' when 'mare/filly' then 'mare' when 'female (as printed ''f'')' then 'mare'
    when 's' then 'stallion' when 'stallion' then 'stallion' when 'stud' then 'stallion' when 'stalliom' then 'stallion' when 'stallion/colt' then 'stallion'
    when 'g' then 'gelding' when 'gelding' then 'gelding'
    when 'c' then 'male' when 'colt' then 'male' when 'm' then 'male' when 'm.' then 'male' when 'male' then 'male'
    when 'h' then 'male' when 'h.' then 'male' when 'male (as printed ''m'')' then 'male'
    else null end $$;

create or replace function horsegpt_read.ent_disp(t text) returns text language sql immutable parallel safe as $$
  select case when t is null then null
         when t = upper(t) or t = lower(t) then regexp_replace(initcap(btrim(t)), '''S\M', '''s', 'g')
         else btrim(t) end $$;

create or replace function horsegpt_read.ent_num(t text) returns numeric language sql immutable parallel safe as $$
  select case when regexp_replace(coalesce(t,''),'[$,\s]','','g') ~ '^\d{1,12}(\.\d+)?$' then regexp_replace(t,'[$,\s]','','g')::numeric end $$;

create or replace function horsegpt_read.ent_state(t text) returns text language sql immutable parallel safe as $$
  select upper((regexp_match(t, ',\s*([A-Za-z]{2})\s*$'))[1]) $$;

create or replace function horsegpt_read.ent_city(t text) returns text language sql immutable parallel safe as $$
  select case when t ~ ',' then nullif(btrim(split_part(t, ',', 1)),'') end $$;

create or replace function horsegpt_read.ent_okname(t text) returns boolean language sql immutable parallel safe as $$
  select t is not null and t !~ '@' and t !~ '\d{3}[-. )]*\d{3}[-. ]*\d{4}' and length(t) <= 100 $$;

create or replace function horsegpt_read.ent_rk(s text) returns int language sql immutable parallel safe as $$
  select case s when 'barrel_horses' then 1 when 'results_money' then 2 when 'incentive_foals' then 3 when 'sale_results' then 4
    when 'produce_records' then 5 when 'nominated_foals' then 6 when 'roping' then 7 when 'equine' then 8 when 'allbreed' then 9 else 20 end $$;

create or replace function horsegpt_read.ent_srank(s text) returns int language sql immutable parallel safe as $$
  select case s when 'barrel' then 1 when 'equine' then 2 when 'roping' then 3 when 'allbreed' then 4 when 'prca' then 3
    when 'incentive' then 5 when 'nominated' then 6 when 'sale' then 7 when 'brd' then 8 else 9 end $$;

-- ============================================================ 2. staging aggregates (clean sources only)
-- barrel results_money (= results where dup_reason is null)
create unlogged table horsegpt_read.ent_stg_rm_h as
select horse_key, count(*)::int results, coalesce(sum(payout) filter (where payout > 0),0) money,
  min(left(event_date,4)::int) filter (where event_date ~ '^(19[5-9]|20[0-2])\d') y1,
  max(left(event_date,4)::int) filter (where event_date ~ '^(19[5-9]|20[0-2])\d') y2,
  mode() within group (order by sire) filter (where horsegpt_read.ent_pname(sire) is not null) sire,
  mode() within group (order by dam) filter (where horsegpt_read.ent_pname(dam) is not null) dam,
  mode() within group (order by dam_sire) filter (where horsegpt_read.ent_pname(dam_sire) is not null) dam_sire,
  mode() within group (order by owner) filter (where owner is not null and btrim(owner) <> '') owner,
  mode() within group (order by breeder) filter (where breeder is not null and btrim(breeder) <> '') breeder
from barrel_db.results_money where horse_key is not null group by horse_key;
create index on horsegpt_read.ent_stg_rm_h(horse_key);

create unlogged table horsegpt_read.ent_stg_rm_r as
select rider_key, count(*)::int results, coalesce(sum(payout) filter (where payout > 0),0) money
from barrel_db.results_money where rider_key is not null group by rider_key;
create index on horsegpt_read.ent_stg_rm_r(rider_key);

create unlogged table horsegpt_read.ent_stg_rm_hr as
select horse_key, rider_key, count(*)::int n,
  min(event_date) filter (where event_date ~ '^\d{4}-\d\d-\d\d$') d1, max(event_date) filter (where event_date ~ '^\d{4}-\d\d-\d\d$') d2
from barrel_db.results_money where horse_key is not null and rider_key is not null group by horse_key, rider_key;
create index on horsegpt_read.ent_stg_rm_hr(horse_key);

-- equine results (not standings/aggregate, not rejected); ids resolved through merged_into
create unlogged table horsegpt_read.ent_stg_eq_r as
select coalesce(h.merged_into, h.id) horse_id, coalesce(p.merged_into, p.id) rider_id, r.owner_id, r.breeder_id, r.payout, e.start_date
from equine_db.results r
left join equine_db.horses h on h.id = r.horse_id
left join equine_db.people p on p.id = r.rider_id
left join equine_db.events e on e.id = r.event_id
where coalesce(r.row_type,'') not in ('standings','aggregate') and r.status::text <> 'rejected';

create unlogged table horsegpt_read.ent_stg_eq_h as
select horse_id, count(*)::int results, coalesce(sum(payout) filter (where payout > 0),0) money,
  min(extract(year from start_date))::int y1, max(extract(year from start_date))::int y2
from horsegpt_read.ent_stg_eq_r where horse_id is not null group by horse_id;
create index on horsegpt_read.ent_stg_eq_h(horse_id);

create unlogged table horsegpt_read.ent_stg_eq_p as
select rider_id, count(*)::int results, coalesce(sum(payout) filter (where payout > 0),0) money
from horsegpt_read.ent_stg_eq_r where rider_id is not null group by rider_id;
create index on horsegpt_read.ent_stg_eq_p(rider_id);

-- prca (runs + history; greatest of the two so overlapping loads are not double counted)
create unlogged table horsegpt_read.ent_stg_prca as
select coalesce(a.id,b.id) id, greatest(coalesce(a.r,0),coalesce(b.r,0))::int results, greatest(coalesce(a.m,0),coalesce(b.m,0)) money
from (select regexp_replace(contestant_id,'\.0$','') id, count(*) r, sum(payoff_grid) filter (where payoff_grid > 0) m from prca_db.runs group by 1) a
full join (select regexp_replace(contestant_id,'\.0$','') id, count(*) r, sum(money) filter (where money > 0) m from prca_db.history_results group by 1) b on a.id = b.id;
create index on horsegpt_read.ent_stg_prca(id);

-- parent-name fill tables (unique sire/dam per horse name per source)
create unlogged table horsegpt_read.ent_stg_fill as
select n, src,
  case when count(distinct sn) = 1 then min(sire) end sire,
  case when count(distinct dn) = 1 then min(dam) end dam
from (
  select horsegpt_read.ent_norm(coalesce(horse_name,horse)) n, 'incentive_foals' src, horsegpt_read.ent_pname(sire) sire, horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)) sn,
         horsegpt_read.ent_pname(dam) dam, horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)) dn from barrel_db.incentive_foals
  union all select horsegpt_read.ent_norm(horse), 'sale_results', horsegpt_read.ent_pname(sire), horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)),
         horsegpt_read.ent_pname(dam), horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)) from barrel_db.sale_results
  union all select horsegpt_read.ent_norm(horse), 'sale_results', horsegpt_read.ent_pname(sire), horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)),
         horsegpt_read.ent_pname(dam), horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)) from barrel_db.sale_results_keeneland
  union all select horsegpt_read.ent_norm(horse), 'sale_results', horsegpt_read.ent_pname(sire), horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)),
         horsegpt_read.ent_pname(dam), horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)) from barrel_db.sale_results_fasigtipton
  union all select horsegpt_read.ent_norm(produce_name), 'produce_records', horsegpt_read.ent_pname(produce_sire), horsegpt_read.ent_norm(horsegpt_read.ent_pname(produce_sire)),
         horsegpt_read.ent_pname(mare), horsegpt_read.ent_norm(horsegpt_read.ent_pname(mare)) from barrel_db.produce_records
  union all select horsegpt_read.ent_norm(coalesce(horse_name,horse)), 'nominated_foals', horsegpt_read.ent_pname(sire), horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)),
         horsegpt_read.ent_pname(dam), horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)) from roping_db.nominated_foals
) q where n is not null group by n, src;
create index on horsegpt_read.ent_stg_fill(src, n);

-- ============================================================ 3. horse observations (one row per source record)
create unlogged table horsegpt_read.ent_stg_obs (
  oid bigserial primary key, src text, skey text, pk text, name text, n text, y int, sx text, breed text, color text,
  sire text, sn text, dam text, dn text, damsire text, ssrc text, dsrc text,
  results int, money numeric, y1 int, y2 int, lk_bk text, lk_ab text, owner_s text, breeder_s text, grp text, c text);

-- barrel horses (sire/dam chain: barrel_horses, results_money, incentive_foals, sale_results, produce_records, nominated_foals)
insert into horsegpt_read.ent_stg_obs(src,skey,name,n,y,sx,breed,sire,dam,damsire,ssrc,dsrc,results,money,y1,y2,lk_ab,owner_s,breeder_s)
select 'barrel', h.horse_key, coalesce(h.horse_name,h.horse_key), h.hn, horsegpt_read.ent_year(h.dob), horsegpt_read.ent_sex(h.sex), h.breed,
  s.v, d.v, coalesce(horsegpt_read.ent_pname(h.dam_sire), horsegpt_read.ent_pname(rm.dam_sire)), s.src, d.src,
  coalesce(rm.results,0), coalesce(rm.money,0), rm.y1, rm.y2, h.allbreed_horse_id,
  case when horsegpt_read.ent_okname(rm.owner) then rm.owner end, case when horsegpt_read.ent_okname(rm.breeder) then rm.breeder end
from (select x.*, horsegpt_read.ent_norm(coalesce(x.horse_name,x.horse_key)) hn from barrel_db.horses x) h
left join horsegpt_read.ent_stg_rm_h rm on rm.horse_key = h.horse_key
left join horsegpt_read.ent_stg_fill f1 on f1.src='incentive_foals' and f1.n = h.hn
left join horsegpt_read.ent_stg_fill f2 on f2.src='sale_results' and f2.n = h.hn
left join horsegpt_read.ent_stg_fill f3 on f3.src='produce_records' and f3.n = h.hn
left join horsegpt_read.ent_stg_fill f4 on f4.src='nominated_foals' and f4.n = h.hn
left join lateral (select v, src from (values
    (horsegpt_read.ent_pname(h.sire),'barrel_horses',1),(horsegpt_read.ent_pname(rm.sire),'results_money',2),(f1.sire,'incentive_foals',3),
    (f2.sire,'sale_results',4),(f3.sire,'produce_records',5),(f4.sire,'nominated_foals',6)) t(v,src,o) where v is not null order by o limit 1) s on true
left join lateral (select v, src from (values
    (horsegpt_read.ent_pname(h.dam),'barrel_horses',1),(horsegpt_read.ent_pname(rm.dam),'results_money',2),(f1.dam,'incentive_foals',3),
    (f2.dam,'sale_results',4),(f3.dam,'produce_records',5),(f4.dam,'nominated_foals',6)) t(v,src,o) where v is not null order by o limit 1) d on true;

-- equine live horses
insert into horsegpt_read.ent_stg_obs(src,skey,name,n,y,sx,breed,color,sire,dam,damsire,ssrc,dsrc,results,money,y1,y2,lk_bk,lk_ab)
select 'equine', h.id::text, h.name, horsegpt_read.ent_norm(h.name), case when h.foal_year between 1900 and 2027 then h.foal_year end,
  horsegpt_read.ent_sex(h.sex), h.breed, h.color,
  coalesce(horsegpt_read.ent_pname(h.sire_name), horsegpt_read.ent_pname(sp.name)),
  coalesce(horsegpt_read.ent_pname(h.dam_name), horsegpt_read.ent_pname(dp.name)),
  horsegpt_read.ent_pname(h.dam_sire_name), 'equine', 'equine',
  coalesce(e.results,0), coalesce(e.money,0), e.y1, e.y2, h.barrel_db_horse_key, h.allbreed_ref
from equine_db.horses h
left join equine_db.horses sp on sp.id = h.sire_id
left join equine_db.horses dp on dp.id = h.dam_id
left join horsegpt_read.ent_stg_eq_h e on e.horse_id = h.id
where h.merged_into is null and h.name is not null;

-- roping horses (key = horse_norm; there is no numeric id)
insert into horsegpt_read.ent_stg_obs(src,skey,name,n,y,breed,sire,dam,ssrc,dsrc,results,money,lk_ab)
select 'roping', horse_norm, horse_name, horsegpt_read.ent_norm(horse_name), horsegpt_read.ent_year(dob), breed,
  coalesce(horsegpt_read.ent_pname(sire), horsegpt_read.ent_pname(allbreed_sire)),
  coalesce(horsegpt_read.ent_pname(dam), horsegpt_read.ent_pname(allbreed_dam)), 'roping', 'roping',
  coalesce(appearances,0)::int, 0, nullif(allbreed_horse_id,'')
from roping_db.horses where horse_name is not null;

-- allbreed identity + gen-1 pedigree (path S = sire, D = dam, DS = dam's sire)
insert into horsegpt_read.ent_stg_obs(src,skey,name,n,y,sx,breed,color,sire,dam,damsire,ssrc,dsrc,results,money,lk_ab)
select 'allbreed', i.horse_id, i.name, horsegpt_read.ent_norm(i.name), horsegpt_read.ent_year(i.dob), horsegpt_read.ent_sex(i.sex), i.breed, i.color,
  horsegpt_read.ent_pname(p.s), horsegpt_read.ent_pname(p.d), horsegpt_read.ent_pname(p.ds), 'allbreed', 'allbreed', 0, 0, i.horse_id
from raw.allbreed_identity i
left join (select horse_id, max(ancestor_name) filter (where path='S') s, max(ancestor_name) filter (where path='D') d, max(ancestor_name) filter (where path='DS') ds
           from raw.allbreed_pedigree where path in ('S','D','DS') group by horse_id) p on p.horse_id = i.horse_id
where i.name is not null;

-- incentive foals (nominated barrel foals)
insert into horsegpt_read.ent_stg_obs(src,name,n,y,sx,sire,dam,ssrc,dsrc,results,money,owner_s,breeder_s)
select 'incentive', coalesce(horse_name,horse), horsegpt_read.ent_norm(coalesce(horse_name,horse)), horsegpt_read.ent_year(horse_dob), horsegpt_read.ent_sex(sex),
  horsegpt_read.ent_pname(sire), horsegpt_read.ent_pname(dam), 'incentive_foals', 'incentive_foals', 0, 0,
  case when horsegpt_read.ent_okname(owner) then nullif(btrim(owner),'') end,
  case when horsegpt_read.ent_okname(coalesce(breeder,nominator)) then nullif(btrim(coalesce(breeder,nominator)),'') end
from barrel_db.incentive_foals where coalesce(horse_name,horse) is not null;

insert into horsegpt_read.ent_stg_obs(src,name,n,sire,dam,damsire,ssrc,dsrc,results,money,owner_s,breeder_s)
select 'incentive', horse_name, horsegpt_read.ent_norm(horse_name), horsegpt_read.ent_pname(sire), horsegpt_read.ent_pname(dam), horsegpt_read.ent_pname(damsire),
  'incentive_foals', 'incentive_foals', 0, 0,
  case when horsegpt_read.ent_okname(owner) then nullif(btrim(owner),'') end,
  case when horsegpt_read.ent_okname(breeder_nominator) then nullif(btrim(breeder_nominator),'') end
from barrel_db.incentive_foal_people where horse_name is not null;

-- roping nominated foals
insert into horsegpt_read.ent_stg_obs(src,name,n,y,sx,sire,dam,ssrc,dsrc,results,money)
select 'nominated', coalesce(horse_name,horse), horsegpt_read.ent_norm(coalesce(horse_name,horse)), horsegpt_read.ent_year(horse_dob), horsegpt_read.ent_sex(sex),
  horsegpt_read.ent_pname(sire), horsegpt_read.ent_pname(dam), 'nominated_foals', 'nominated_foals', 0, 0
from roping_db.nominated_foals where coalesce(horse_name,horse) is not null;

-- sale horses (deduped by name/foal year/sire/dam; skey is that md5 so ent_sale can find it again)
insert into horsegpt_read.ent_stg_obs(src,skey,name,n,y,sx,sire,dam,ssrc,dsrc,results,money)
select distinct on (k) 'sale', k, horse, n, y, sx, sire, dam, 'sale_results', 'sale_results', 0, 0
from (
  select horse, horsegpt_read.ent_norm(horse) n, horsegpt_read.ent_year(foal_date) y, horsegpt_read.ent_sex(sex) sx,
    horsegpt_read.ent_pname(sire) sire, horsegpt_read.ent_pname(dam) dam,
    md5(coalesce(horsegpt_read.ent_norm(horse),'')||'|'||coalesce(horsegpt_read.ent_year(foal_date)::text,'')||'|'||
        coalesce(horsegpt_read.ent_norm(horsegpt_read.ent_pname(sire)),'')||'|'||coalesce(horsegpt_read.ent_norm(horsegpt_read.ent_pname(dam)),'')) k
  from (select horse,sire,dam,foal_date,sex,is_aggregate from barrel_db.sale_results
        union all select horse,sire,dam,foal_date,sex,is_aggregate from barrel_db.sale_results_keeneland
        union all select horse,sire,dam,foal_date,sex,is_aggregate from barrel_db.sale_results_fasigtipton) s
  where horse is not null and is_aggregate is distinct from 'true'
) q where n is not null order by k;

update horsegpt_read.ent_stg_obs set sn = horsegpt_read.ent_norm(sire), dn = horsegpt_read.ent_norm(dam);
delete from horsegpt_read.ent_stg_obs where n is null or n ~ '^(hip|lot|unnamed|unknown|tbd|no name)( [0-9]+)?$' or n !~ '[a-z]';
create index on horsegpt_read.ent_stg_obs(src, skey);
create index on horsegpt_read.ent_stg_obs(lk_ab);
create index on horsegpt_read.ent_stg_obs(n);

-- ============================================================ 4. clustering (merge across sources)
-- 4a. hard links (known cross references)
update horsegpt_read.ent_stg_obs set grp = 'bk:'||skey where src = 'barrel';
update horsegpt_read.ent_stg_obs o set grp = 'bk:'||o.lk_bk from horsegpt_read.ent_stg_obs b
  where o.src='equine' and o.lk_bk is not null and b.src='barrel' and b.skey = o.lk_bk;
update horsegpt_read.ent_stg_obs a set grp = coalesce(
    (select min('bk:'||b.skey) from horsegpt_read.ent_stg_obs b where b.src='barrel' and b.lk_ab = a.skey), 'ab:'||a.skey)
  where a.src = 'allbreed';
update horsegpt_read.ent_stg_obs o set grp = a.grp from horsegpt_read.ent_stg_obs a
  where o.src in ('roping','equine') and o.grp is null and o.lk_ab is not null and a.src='allbreed' and a.skey = o.lk_ab;
update horsegpt_read.ent_stg_obs set grp = 'o:'||oid where grp is null;
create index on horsegpt_read.ent_stg_obs(grp);

-- 4b. soft merge by normalized name + foal year (+ sire); never across conflicting year/sire/sex
create unlogged table horsegpt_read.ent_stg_e as
select grp eid, min(n) n, max(y) y, min(sn) sn,
  case when bool_or(sx='mare') and not bool_or(sx in ('stallion','gelding','male')) then 'F'
       when bool_or(sx in ('stallion','gelding','male')) and not bool_or(sx='mare') then 'M' end sc,
  null::text c
from horsegpt_read.ent_stg_obs group by grp;
create index on horsegpt_read.ent_stg_e(eid);
create index on horsegpt_read.ent_stg_e(n);

-- pass 1: name + year + sire all known and equal
update horsegpt_read.ent_stg_e e set c = k.c
from (select n, y, sn, min(eid) c from horsegpt_read.ent_stg_e where y is not null and sn is not null group by 1,2,3) k
where e.y is not null and e.sn is not null and e.n = k.n and e.y = k.y and e.sn = k.sn;
create unlogged table horsegpt_read.ent_stg_cl as
  select c, n, max(y) y, max(sn) sn, case when count(distinct sc)=1 then max(sc) end sc from horsegpt_read.ent_stg_e where c is not null group by c, n;
create index on horsegpt_read.ent_stg_cl(n);
-- pass 2: year known, sire unknown -> join the single (name, year) cluster, else group together
update horsegpt_read.ent_stg_e e set c = o.c
from (select e2.eid, min(cl.c) c from horsegpt_read.ent_stg_e e2 join horsegpt_read.ent_stg_cl cl on cl.n=e2.n and cl.y=e2.y and (e2.sc is null or cl.sc is null or e2.sc=cl.sc)
      where e2.c is null and e2.y is not null and e2.sn is null group by e2.eid having count(distinct cl.c)=1) o
where e.eid = o.eid;
update horsegpt_read.ent_stg_e e set c = k.c
from (select n, y, min(eid) c from horsegpt_read.ent_stg_e where c is null and y is not null group by 1,2) k
where e.c is null and e.y is not null and e.n = k.n and e.y = k.y;
truncate horsegpt_read.ent_stg_cl;
insert into horsegpt_read.ent_stg_cl select c, n, max(y), max(sn), case when count(distinct sc)=1 then max(sc) end from horsegpt_read.ent_stg_e where c is not null group by c, n;
-- pass 3: sire known, year unknown -> join the single (name, sire) cluster, else group together
update horsegpt_read.ent_stg_e e set c = o.c
from (select e2.eid, min(cl.c) c from horsegpt_read.ent_stg_e e2 join horsegpt_read.ent_stg_cl cl on cl.n=e2.n and cl.sn=e2.sn and (e2.sc is null or cl.sc is null or e2.sc=cl.sc)
      where e2.c is null and e2.y is null and e2.sn is not null group by e2.eid having count(distinct cl.c)=1) o
where e.eid = o.eid;
update horsegpt_read.ent_stg_e e set c = k.c
from (select n, sn, min(eid) c from horsegpt_read.ent_stg_e where c is null and y is null and sn is not null group by 1,2) k
where e.c is null and e.y is null and e.sn is not null and e.n = k.n and e.sn = k.sn;
truncate horsegpt_read.ent_stg_cl;
insert into horsegpt_read.ent_stg_cl select c, n, max(y), max(sn), case when count(distinct sc)=1 then max(sc) end from horsegpt_read.ent_stg_e where c is not null group by c, n;
-- pass 4: nothing known but the name -> join only when exactly one cluster carries that name
update horsegpt_read.ent_stg_e e set c = o.c
from (select e2.eid, min(cl.c) c from horsegpt_read.ent_stg_e e2 join horsegpt_read.ent_stg_cl cl on cl.n=e2.n and (e2.sc is null or cl.sc is null or e2.sc=cl.sc)
      where e2.c is null and e2.y is null and e2.sn is null group by e2.eid having count(distinct cl.c)=1) o
where e.eid = o.eid;
-- pass 4b: several same-name clusters but exactly one with recorded results -> join that one
create unlogged table horsegpt_read.ent_stg_cr as
select e.c, sum(o.results) r from horsegpt_read.ent_stg_obs o join horsegpt_read.ent_stg_e e on e.eid = o.grp where e.c is not null group by e.c;
create index on horsegpt_read.ent_stg_cr(c);
update horsegpt_read.ent_stg_e e set c = o.c
from (select e2.eid, min(cl.c) c from horsegpt_read.ent_stg_e e2 join horsegpt_read.ent_stg_cl cl on cl.n=e2.n and (e2.sc is null or cl.sc is null or e2.sc=cl.sc)
      join horsegpt_read.ent_stg_cr cr on cr.c = cl.c and cr.r > 0
      where e2.c is null and e2.y is null and e2.sn is null group by e2.eid having count(distinct cl.c)=1) o
where e.eid = o.eid;
update horsegpt_read.ent_stg_e e set c = k.c
from (select n, min(eid) c from horsegpt_read.ent_stg_e where c is null group by 1) k
where e.c is null and e.n = k.n;

update horsegpt_read.ent_stg_obs o set c = e.c from horsegpt_read.ent_stg_e e where o.grp = e.eid;
create index on horsegpt_read.ent_stg_obs(c);

-- ============================================================ 5. one row per horse cluster
create unlogged table horsegpt_read.ent_stg_hr as
select c, max(r)::int results, max(m) money, min(y1) y1, max(y2) y2 from (
  select c, src, sum(results) r, sum(money) m, min(y1) y1, max(y2) y2 from horsegpt_read.ent_stg_obs group by c, src) t group by c;
create index on horsegpt_read.ent_stg_hr(c);

create unlogged table horsegpt_read.ent_stg_h0 as
select o.c,
  case when bool_or(o.src='barrel')   then 'barrel:'||min(o.skey) filter (where o.src='barrel')
       when bool_or(o.src='equine')   then 'equine:'||(min(o.skey::bigint) filter (where o.src='equine'))::text
       when bool_or(o.src='roping')   then 'roping:'||min(o.skey) filter (where o.src='roping')
       when bool_or(o.src='allbreed') then 'allbreed:'||min(o.skey) filter (where o.src='allbreed')
       else 'name:'||min(o.n)||':'||coalesce(max(o.y)::text,'')||coalesce(':'||min(o.sn),'') end ck,
  null::text slug,
  horsegpt_read.ent_disp((array_agg(o.name order by (o.name <> upper(o.name) and o.name <> lower(o.name)) desc, horsegpt_read.ent_srank(o.src), o.oid))[1]) name,
  (array_agg(o.n order by horsegpt_read.ent_srank(o.src), o.oid))[1] n,
  (array_agg(o.sx order by horsegpt_read.ent_srank(o.src), o.oid) filter (where o.sx is not null))[1] sex,
  (array_agg(o.breed order by horsegpt_read.ent_srank(o.src), o.oid) filter (where o.breed is not null and btrim(o.breed) <> ''))[1] breed,
  (array_agg(o.color order by horsegpt_read.ent_srank(o.src), o.oid) filter (where o.color is not null and btrim(o.color) <> ''))[1] color,
  (array_agg(o.y order by horsegpt_read.ent_srank(o.src), o.oid) filter (where o.y is not null))[1] foal_year,
  (array_agg(o.sire order by horsegpt_read.ent_rk(o.ssrc), o.oid) filter (where o.sire is not null))[1] sire_name,
  (array_agg(o.ssrc order by horsegpt_read.ent_rk(o.ssrc), o.oid) filter (where o.sire is not null))[1] sire_source,
  (array_agg(o.dam order by horsegpt_read.ent_rk(o.dsrc), o.oid) filter (where o.dam is not null))[1] dam_name,
  (array_agg(o.damsire order by horsegpt_read.ent_rk(o.ssrc), o.oid) filter (where o.damsire is not null))[1] dam_sire_name,
  null::text sn, null::text dn,
  coalesce(max(r.results),0) results, coalesce(max(r.money),0) money, max(r.y1) first_year, max(r.y2) last_year,
  jsonb_strip_nulls(jsonb_build_object(
    'barrel',   jsonb_agg(distinct o.skey) filter (where o.src='barrel'),
    'equine',   jsonb_agg(distinct o.skey) filter (where o.src='equine'),
    'roping',   jsonb_agg(distinct o.skey) filter (where o.src='roping'),
    'allbreed', jsonb_agg(distinct o.skey) filter (where o.src='allbreed'))) sources,
  bool_or(o.src='barrel') has_barrel
from horsegpt_read.ent_stg_obs o left join horsegpt_read.ent_stg_hr r on r.c = o.c
group by o.c;
-- first_year must be the earliest, not the latest: recompute
update horsegpt_read.ent_stg_h0 h set first_year = r.y1 from horsegpt_read.ent_stg_hr r where r.c = h.c;

-- barrel horses still without sire/dam: unique name match in allbreed, then equine
update horsegpt_read.ent_stg_h0 h set sire_name = x.s, sire_source = 'allbreed_name'
from (select n, min(sire) s from horsegpt_read.ent_stg_obs where src='allbreed' and sn is not null group by n having count(distinct sn)=1) x
where h.has_barrel and h.sire_name is null and h.n = x.n;
update horsegpt_read.ent_stg_h0 h set sire_name = x.s, sire_source = 'equine_name'
from (select n, min(sire) s from horsegpt_read.ent_stg_obs where src='equine' and sn is not null group by n having count(distinct sn)=1) x
where h.has_barrel and h.sire_name is null and h.n = x.n;
update horsegpt_read.ent_stg_h0 h set dam_name = x.s
from (select n, min(dam) s from horsegpt_read.ent_stg_obs where src='allbreed' and dn is not null group by n having count(distinct dn)=1) x
where h.has_barrel and h.dam_name is null and h.n = x.n;
update horsegpt_read.ent_stg_h0 h set dam_name = x.s
from (select n, min(dam) s from horsegpt_read.ent_stg_obs where src='equine' and dn is not null group by n having count(distinct dn)=1) x
where h.has_barrel and h.dam_name is null and h.n = x.n;
update horsegpt_read.ent_stg_h0 set sn = horsegpt_read.ent_norm(sire_name), dn = horsegpt_read.ent_norm(dam_name);

-- stable slugs, collisions resolved deterministically
update horsegpt_read.ent_stg_h0 set slug = left(md5(ck),12);
with d as (select c, row_number() over (partition by slug order by c) rn from horsegpt_read.ent_stg_h0)
update horsegpt_read.ent_stg_h0 h set slug = left(md5(h.ck||'#'||d.rn),12) from d where d.c = h.c and d.rn > 1;
create unique index on horsegpt_read.ent_stg_h0(slug);
create index on horsegpt_read.ent_stg_h0(n);
create index on horsegpt_read.ent_stg_h0(c);

-- ============================================================ 6. parent links (unambiguous by name) + parent horses
-- stallions named in incentive enrollments: mark the best same-name horse as stallion before offspring are linked
alter table horsegpt_read.ent_stg_h0 add column enr boolean not null default false;
update horsegpt_read.ent_stg_h0 h set sex = 'stallion', enr = true from (
  select distinct on (e.n) e.n, h2.slug from (select horsegpt_read.ent_norm(stallion) n from barrel_db.stallion_incentive_enrollment
      union select horsegpt_read.ent_norm(stallion) from roping_db.stallion_enrollments) e
  join horsegpt_read.ent_stg_h0 h2 on h2.n = e.n and (h2.sex is null or h2.sex in ('male','stallion'))
  where e.n ~ '[a-z]' order by e.n, h2.results desc, (h2.sex = 'stallion') desc, h2.slug) b
where h.slug = b.slug;
-- sire candidates: same name, not a mare/gelding, born before the child when both years known
create unlogged table horsegpt_read.ent_stg_sc as
select h.slug child, p.slug par, (p.sex = 'stallion') isst, p.enr
from horsegpt_read.ent_stg_h0 h join horsegpt_read.ent_stg_h0 p
  on p.n = h.sn and p.slug <> h.slug and (p.sex is null or p.sex in ('male','stallion')) and (p.foal_year is null or h.foal_year is null or p.foal_year < h.foal_year)
where h.sn is not null;
create index on horsegpt_read.ent_stg_sc(child);
create unlogged table horsegpt_read.ent_stg_dc as
select h.slug child, p.slug par, (p.sex = 'mare') isst, false enr
from horsegpt_read.ent_stg_h0 h join horsegpt_read.ent_stg_h0 p
  on p.n = h.dn and p.slug <> h.slug and (p.sex is null or p.sex = 'mare') and (p.foal_year is null or h.foal_year is null or p.foal_year < h.foal_year)
where h.dn is not null;
create index on horsegpt_read.ent_stg_dc(child);

create unlogged table horsegpt_read.ent_stg_sl as
select child, (array_agg(par order by enr desc, isst desc, par))[1] par from horsegpt_read.ent_stg_sc group by child
having count(*) = 1 or count(*) filter (where enr) = 1 or count(*) filter (where isst) = 1;
create unlogged table horsegpt_read.ent_stg_dl as
select child, (array_agg(par order by enr desc, isst desc, par))[1] par from horsegpt_read.ent_stg_dc group by child
having count(*) = 1 or count(*) filter (where enr) = 1 or count(*) filter (where isst) = 1;
create index on horsegpt_read.ent_stg_sl(child);
create index on horsegpt_read.ent_stg_dl(child);

-- parents with no candidate at all become horses of their own (stallion / mare)
create unlogged table horsegpt_read.ent_stg_np as
select 'S'::text role, h.sn n, min(h.sire_name) nm from horsegpt_read.ent_stg_h0 h
  where h.sn is not null and not exists (select 1 from horsegpt_read.ent_stg_sc s where s.child = h.slug) group by h.sn
union all
select 'D', h.dn, min(h.dam_name) from horsegpt_read.ent_stg_h0 h
  where h.dn is not null and not exists (select 1 from horsegpt_read.ent_stg_dc s where s.child = h.slug) group by h.dn;
alter table horsegpt_read.ent_stg_np add column ck text, add column slug text;
update horsegpt_read.ent_stg_np set ck = 'name:'||n||':';
create index on horsegpt_read.ent_stg_h0(ck);
create index on horsegpt_read.ent_stg_np(ck);
update horsegpt_read.ent_stg_np np set ck = ck || 'sire' where role = 'S' and exists (select 1 from horsegpt_read.ent_stg_h0 h where h.ck = np.ck);
update horsegpt_read.ent_stg_np np set ck = ck || 'dam'  where role = 'D' and (exists (select 1 from horsegpt_read.ent_stg_h0 h where h.ck = np.ck)
   or exists (select 1 from horsegpt_read.ent_stg_np s where s.role='S' and s.ck = np.ck));
update horsegpt_read.ent_stg_np set slug = left(md5(ck),12);
update horsegpt_read.ent_stg_np np set slug = left(md5(ck||'#np'),12) where exists (select 1 from horsegpt_read.ent_stg_h0 h where h.slug = np.slug);
create index on horsegpt_read.ent_stg_np(role, n);

create table horsegpt_read.ent_horse as
select h.slug, h.name, h.n as name_norm, h.sex, h.breed, h.foal_year, h.color,
  coalesce(sl.par, snp.slug) as sire_slug, coalesce(dl.par, dnp.slug) as dam_slug,
  h.sire_name, h.dam_name, h.dam_sire_name, h.sire_source, null::text as breeder_slug,
  h.results, h.money, 0::int as sales, 0::int as offspring, false as is_sire, false as is_dam,
  h.sources, h.first_year, h.last_year
from horsegpt_read.ent_stg_h0 h
left join horsegpt_read.ent_stg_sl sl on sl.child = h.slug
left join horsegpt_read.ent_stg_dl dl on dl.child = h.slug
left join horsegpt_read.ent_stg_np snp on snp.role='S' and snp.n = h.sn and not exists (select 1 from horsegpt_read.ent_stg_sc x where x.child = h.slug)
left join horsegpt_read.ent_stg_np dnp on dnp.role='D' and dnp.n = h.dn and not exists (select 1 from horsegpt_read.ent_stg_dc x where x.child = h.slug)
union all
select np.slug, horsegpt_read.ent_disp(np.nm), np.n, case np.role when 'S' then 'stallion' else 'mare' end, null, null::int, null,
  null, null, null, null, null, null, null::text, 0, 0, 0, 0, false, false, '{}'::jsonb, null::int, null::int
from horsegpt_read.ent_stg_np np;
alter table horsegpt_read.ent_horse add primary key (slug);
create index ent_horse_name_pat on horsegpt_read.ent_horse (name_norm text_pattern_ops);
create index ent_horse_sire on horsegpt_read.ent_horse (sire_slug) where sire_slug is not null;
create index ent_horse_dam on horsegpt_read.ent_horse (dam_slug) where dam_slug is not null;

-- offspring counts + roles
update horsegpt_read.ent_horse p set offspring = x.c, is_sire = true
from (select sire_slug s, count(*) c from horsegpt_read.ent_horse where sire_slug is not null group by 1) x where p.slug = x.s;
update horsegpt_read.ent_horse p set offspring = p.offspring + x.c, is_dam = true
from (select dam_slug s, count(*) c from horsegpt_read.ent_horse where dam_slug is not null group by 1) x where p.slug = x.s;

-- every stallion in an incentive enrollment must exist as a stallion horse
create unlogged table horsegpt_read.ent_stg_enr as
select n, min(nm) nm from (
  select horsegpt_read.ent_norm(stallion) n, stallion nm from barrel_db.stallion_incentive_enrollment
  union all select horsegpt_read.ent_norm(stallion), stallion from roping_db.stallion_enrollments) q
where n is not null and n ~ '[a-z]' and length(n) >= 2 and horsegpt_read.ent_pname(n) is not null group by n;
alter table horsegpt_read.ent_stg_enr add column slug text;
update horsegpt_read.ent_stg_enr e set slug = (
  select h.slug from horsegpt_read.ent_horse h where h.name_norm = e.n and (h.sex is null or h.sex in ('male','stallion'))
  order by (h.sex = 'stallion') desc, h.is_sire desc, h.results desc nulls last, h.slug limit 1);
create unlogged table horsegpt_read.ent_stg_enr_new as
select n, nm, case when exists (select 1 from horsegpt_read.ent_horse x where x.slug = left(md5('name:'||n||':'),12))
                   then left(md5('name:'||n||':stallion'),12) else left(md5('name:'||n||':'),12) end slug
from horsegpt_read.ent_stg_enr where slug is null;
insert into horsegpt_read.ent_horse(slug,name,name_norm,sex,results,money,sales,offspring,is_sire,is_dam,sources)
select slug, horsegpt_read.ent_disp(nm), n, 'stallion', 0, 0, 0, 0, true, false, '{}'::jsonb from horsegpt_read.ent_stg_enr_new;
update horsegpt_read.ent_stg_enr e set slug = en.slug from horsegpt_read.ent_stg_enr_new en where e.n = en.n;
update horsegpt_read.ent_horse h set is_sire = true, sex = 'stallion' from horsegpt_read.ent_stg_enr e where h.slug = e.slug;

-- sex from role when still unknown
update horsegpt_read.ent_horse set sex = 'stallion' where is_sire and sex in ('male') ;
update horsegpt_read.ent_horse set sex = 'stallion' where is_sire and sex is null and not is_dam;
update horsegpt_read.ent_horse set sex = 'mare' where is_dam and sex is null and not is_sire;

-- ============================================================ 7. sales
create table horsegpt_read.ent_sale (
  horse_slug text, sale_name text, sale_date date, hip text, price numeric, currency text, status text, source_label text, source_url text);
insert into horsegpt_read.ent_sale
select distinct h.slug, s.sale_name, horsegpt_read.d(s.sale_date), s.hip, horsegpt_read.ent_num(s.price), s.currency, s.result_status,
  coalesce(s.source_platform, 'Sale results'), s.source_url
from (select horse,sire,dam,foal_date,is_aggregate,sale_name,sale_date,hip,price,currency,result_status,source_platform,source_url from barrel_db.sale_results
      union all select horse,sire,dam,foal_date,is_aggregate,sale_name,sale_date,hip,price,currency,result_status,source_platform,source_url from barrel_db.sale_results_keeneland
      union all select horse,sire,dam,foal_date,is_aggregate,sale_name,sale_date,hip,price,currency,result_status,source_platform,source_url from barrel_db.sale_results_fasigtipton) s
join horsegpt_read.ent_stg_obs o on o.src = 'sale' and o.skey = md5(coalesce(horsegpt_read.ent_norm(s.horse),'')||'|'||coalesce(horsegpt_read.ent_year(s.foal_date)::text,'')||'|'||
        coalesce(horsegpt_read.ent_norm(horsegpt_read.ent_pname(s.sire)),'')||'|'||coalesce(horsegpt_read.ent_norm(horsegpt_read.ent_pname(s.dam)),''))
join horsegpt_read.ent_stg_h0 h on h.c = o.c
where s.horse is not null and s.is_aggregate is distinct from 'true';
insert into horsegpt_read.ent_sale
select distinct h.slug, coalesce(pg.name, 'Sale'), s.sale_date, s.hip, s.price, s.currency, case when s.rna then 'RNA' else 'sold' end, 'equine_db sales', null
from equine_db.sales s
join equine_db.horses eh on eh.id = s.horse_id
join horsegpt_read.ent_stg_obs o on o.src = 'equine' and o.skey = coalesce(eh.merged_into, eh.id)::text
join horsegpt_read.ent_stg_h0 h on h.c = o.c
left join equine_db.programs pg on pg.id = s.program_id;
create index ent_sale_horse on horsegpt_read.ent_sale (horse_slug);
update horsegpt_read.ent_horse h set sales = x.c from (select horse_slug, count(*)::int c from horsegpt_read.ent_sale group by 1) x where h.slug = x.horse_slug;

-- ============================================================ 8. people
create unlogged table horsegpt_read.ent_stg_pobs (
  pid bigserial primary key, src text, role text, skey text, pk text, name text, n text, st text, city text, results int default 0, money numeric default 0, grp text, c text);

insert into horsegpt_read.ent_stg_pobs(src,role,skey,name,n,st,city,results,money)
select 'barrel','rider', r.rider_key, r.rider_name, horsegpt_read.ent_norm(r.rider_name), horsegpt_read.ent_state(r.hometown), horsegpt_read.ent_city(r.hometown),
  coalesce(x.results,0), coalesce(x.money,0)
from barrel_db.riders r left join horsegpt_read.ent_stg_rm_r x on x.rider_key = r.rider_key
where r.rider_name is not null and horsegpt_read.ent_okname(r.rider_name);
insert into horsegpt_read.ent_stg_pobs(src,role,skey,name,n,st,results,money)
select 'equine', null, p.id::text, p.display_name, horsegpt_read.ent_norm(p.display_name), case when length(btrim(p.state)) = 2 then upper(btrim(p.state)) end,
  coalesce(x.results,0), coalesce(x.money,0)
from equine_db.people p left join horsegpt_read.ent_stg_eq_p x on x.rider_id = p.id
where p.merged_into is null and p.display_name is not null and horsegpt_read.ent_okname(p.display_name);
insert into horsegpt_read.ent_stg_pobs(src,role,skey,pk,name,n,st,city,results,money,grp)
select 'prca','rider', c.contestant_id, regexp_replace(c.contestant_id,'\.0$',''), c.contestant_name, horsegpt_read.ent_norm(c.contestant_name),
  horsegpt_read.ent_state(c.hometown), horsegpt_read.ent_city(c.hometown), coalesce(x.results,0), coalesce(x.money,0), 'prca:'||regexp_replace(c.contestant_id,'\.0$','')
from prca_db.api_contestants c left join horsegpt_read.ent_stg_prca x on x.id = regexp_replace(c.contestant_id,'\.0$','')
where c.contestant_name is not null and horsegpt_read.ent_okname(c.contestant_name);
insert into horsegpt_read.ent_stg_pobs(src,role,skey,pk,name,n,st,city,results,money,grp)
select 'roping','roper', r.contestant_id, regexp_replace(r.contestant_id,'\.0$',''), r.roper_name, horsegpt_read.ent_norm(r.roper_name),
  horsegpt_read.ent_state(r.hometown), horsegpt_read.ent_city(r.hometown), coalesce(r.runs,0)::int, coalesce(r.usd_grid,0), 'prca:'||regexp_replace(r.contestant_id,'\.0$','')
from roping_db.ropers r where r.roper_name is not null and horsegpt_read.ent_okname(r.roper_name);
-- breeders (raw.breeder_person: names/state only)
insert into horsegpt_read.ent_stg_pobs(src,role,skey,name,n,st,city)
select 'brd','breeder', n, max(breeder_raw), n, max(case when length(btrim(location_state))=2 then upper(btrim(location_state)) end), max(location_city)
from (select horsegpt_read.ent_norm(coalesce(breeder_norm,breeder_raw)) n, breeder_raw, location_state, location_city from raw.breeder_person
      where horsegpt_read.ent_okname(breeder_raw)) q where n is not null and n ~ '[a-z]' and length(n) >= 3 group by n;
-- owners / breeders / stallion owners named on horse records, payouts and enrollments
insert into horsegpt_read.ent_stg_pobs(src,role,skey,name,n)
select 'str', role, n, min(nm), n from (
  select 'owner' role, horsegpt_read.ent_norm(owner_s) n, owner_s nm from horsegpt_read.ent_stg_obs where owner_s is not null
  union all select 'breeder', horsegpt_read.ent_norm(breeder_s), breeder_s from horsegpt_read.ent_stg_obs where breeder_s is not null
  union all select 'owner', horsegpt_read.ent_norm(owner), owner from barrel_db.incentive_payouts_clean where horsegpt_read.ent_okname(owner)
  union all select 'stallion_owner', horsegpt_read.ent_norm(owner_or_nominator), owner_or_nominator from barrel_db.stallion_incentive_enrollment where horsegpt_read.ent_okname(owner_or_nominator)
) q where n is not null and n ~ '[a-z]' and length(n) >= 3 group by role, n;
update horsegpt_read.ent_stg_pobs set grp = coalesce(grp, 'p:'||pid);
delete from horsegpt_read.ent_stg_pobs where n is null or n !~ '[a-z]';
create index on horsegpt_read.ent_stg_pobs(src, skey);
create index on horsegpt_read.ent_stg_pobs(grp);

create unlogged table horsegpt_read.ent_stg_pe as
select grp eid, min(n) n, max(st) st, null::text c from horsegpt_read.ent_stg_pobs group by grp;
create index on horsegpt_read.ent_stg_pe(eid);
update horsegpt_read.ent_stg_pe e set c = k.c from (select n, st, min(eid) c from horsegpt_read.ent_stg_pe where st is not null group by 1,2) k
  where e.st is not null and e.n = k.n and e.st = k.st;
create unlogged table horsegpt_read.ent_stg_pcl as select c, n from horsegpt_read.ent_stg_pe where c is not null group by c, n;
create index on horsegpt_read.ent_stg_pcl(n);
update horsegpt_read.ent_stg_pe e set c = o.c
from (select e2.eid, min(cl.c) c from horsegpt_read.ent_stg_pe e2 join horsegpt_read.ent_stg_pcl cl on cl.n = e2.n
      where e2.c is null and e2.st is null group by e2.eid having count(distinct cl.c) = 1) o where e.eid = o.eid;
update horsegpt_read.ent_stg_pe e set c = k.c from (select n, min(eid) c from horsegpt_read.ent_stg_pe where c is null group by 1) k
  where e.c is null and e.n = k.n;
update horsegpt_read.ent_stg_pobs o set c = e.c from horsegpt_read.ent_stg_pe e where o.grp = e.eid;
create index on horsegpt_read.ent_stg_pobs(c);

create unlogged table horsegpt_read.ent_stg_p0 as
select o.c,
  case when bool_or(o.src='barrel') then 'barrel:'||min(o.skey) filter (where o.src='barrel')
       when bool_or(o.src='equine') then 'equine:'||(min(o.skey::bigint) filter (where o.src='equine'))::text
       when bool_or(o.src='prca')   then 'prca:'||min(o.pk) filter (where o.src='prca')
       when bool_or(o.src='roping') then 'roping:'||min(o.skey) filter (where o.src='roping')
       else 'name:'||min(o.n)||':'||coalesce(max(o.st),'') end ck,
  null::text slug,
  horsegpt_read.ent_disp((array_agg(o.name order by (o.name <> upper(o.name) and o.name <> lower(o.name)) desc, horsegpt_read.ent_srank(o.src), o.pid))[1]) name,
  (array_agg(o.n order by horsegpt_read.ent_srank(o.src), o.pid))[1] n,
  (array_agg(o.city order by horsegpt_read.ent_srank(o.src), o.pid) filter (where o.city is not null))[1] city,
  max(o.st) state,
  array_agg(distinct o.role order by o.role) filter (where o.role is not null) roles,
  coalesce(max(o.results),0)::int results, coalesce(max(o.money),0) money,
  jsonb_strip_nulls(jsonb_build_object(
    'barrel', jsonb_agg(distinct o.skey) filter (where o.src='barrel'),
    'equine', jsonb_agg(distinct o.skey) filter (where o.src='equine'),
    'prca',   jsonb_agg(distinct o.pk) filter (where o.src in ('prca','roping')),
    'roping', jsonb_agg(distinct o.skey) filter (where o.src='roping'))) sources
from horsegpt_read.ent_stg_pobs o group by o.c;
update horsegpt_read.ent_stg_p0 set slug = left(md5(ck),12);
with d as (select c, row_number() over (partition by slug order by c) rn from horsegpt_read.ent_stg_p0)
update horsegpt_read.ent_stg_p0 p set slug = left(md5(p.ck||'#'||d.rn),12) from d where d.c = p.c and d.rn > 1;
create unique index on horsegpt_read.ent_stg_p0(slug);
create index on horsegpt_read.ent_stg_p0(c);

-- ============================================================ 9. horse <-> person links
create unlogged table horsegpt_read.ent_stg_hp (hs text, ps text, role text, n int, d1 date, d2 date);
-- barrel riders
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'rider', sum(x.n)::int, horsegpt_read.d(min(x.d1)), horsegpt_read.d(max(x.d2))
from horsegpt_read.ent_stg_rm_hr x
join horsegpt_read.ent_stg_obs ho on ho.src='barrel' and ho.skey = x.horse_key
join horsegpt_read.ent_stg_h0 h on h.c = ho.c
join horsegpt_read.ent_stg_pobs po on po.src='barrel' and po.skey = x.rider_key
join horsegpt_read.ent_stg_p0 p on p.c = po.c
group by 1,2;
-- equine riders / owners / breeders
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'rider', count(*)::int, min(x.start_date), max(x.start_date)
from horsegpt_read.ent_stg_eq_r x
join horsegpt_read.ent_stg_obs ho on ho.src='equine' and ho.skey = x.horse_id::text
join horsegpt_read.ent_stg_h0 h on h.c = ho.c
join horsegpt_read.ent_stg_pobs po on po.src='equine' and po.skey = x.rider_id::text
join horsegpt_read.ent_stg_p0 p on p.c = po.c
where x.horse_id is not null and x.rider_id is not null group by 1,2;
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'owner', count(*)::int, min(x.start_date), max(x.start_date)
from horsegpt_read.ent_stg_eq_r x
join horsegpt_read.ent_stg_obs ho on ho.src='equine' and ho.skey = x.horse_id::text
join horsegpt_read.ent_stg_h0 h on h.c = ho.c
join horsegpt_read.ent_stg_pobs po on po.src='equine' and po.skey = x.owner_id::text
join horsegpt_read.ent_stg_p0 p on p.c = po.c
where x.horse_id is not null and x.owner_id is not null group by 1,2;
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'breeder', count(*)::int, min(x.start_date), max(x.start_date)
from horsegpt_read.ent_stg_eq_r x
join horsegpt_read.ent_stg_obs ho on ho.src='equine' and ho.skey = x.horse_id::text
join horsegpt_read.ent_stg_h0 h on h.c = ho.c
join horsegpt_read.ent_stg_pobs po on po.src='equine' and po.skey = x.breeder_id::text
join horsegpt_read.ent_stg_p0 p on p.c = po.c
where x.horse_id is not null and x.breeder_id is not null group by 1,2;
-- owner / breeder named on the horse record
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'owner', count(*)::int, null, null
from horsegpt_read.ent_stg_obs o join horsegpt_read.ent_stg_h0 h on h.c = o.c
join horsegpt_read.ent_stg_pobs po on po.src='str' and po.role='owner' and po.skey = horsegpt_read.ent_norm(o.owner_s)
join horsegpt_read.ent_stg_p0 p on p.c = po.c
where o.owner_s is not null group by 1,2;
insert into horsegpt_read.ent_stg_hp
select h.slug, p.slug, 'breeder', count(*)::int, null, null
from horsegpt_read.ent_stg_obs o join horsegpt_read.ent_stg_h0 h on h.c = o.c
join horsegpt_read.ent_stg_pobs po on po.src='str' and po.role='breeder' and po.skey = horsegpt_read.ent_norm(o.breeder_s)
join horsegpt_read.ent_stg_p0 p on p.c = po.c
where o.breeder_s is not null group by 1,2;
-- incentive payouts: owner + money for horses whose name is unique
create unlogged table horsegpt_read.ent_stg_hn as
select name_norm n, min(slug) slug from horsegpt_read.ent_horse group by 1 having count(*) = 1;
create index on horsegpt_read.ent_stg_hn(n);
insert into horsegpt_read.ent_stg_hp
select hn.slug, p.slug, 'owner', count(*)::int, null, null
from barrel_db.incentive_payouts_clean x
join horsegpt_read.ent_stg_hn hn on hn.n = horsegpt_read.ent_norm(x.horse)
join horsegpt_read.ent_stg_pobs po on po.src='str' and po.role='owner' and po.skey = horsegpt_read.ent_norm(x.owner)
join horsegpt_read.ent_stg_p0 p on p.c = po.c
group by 1,2;
update horsegpt_read.ent_horse h set results = h.results + x.c, money = h.money + x.m
from (select hn.slug, count(*)::int c, sum(x.payout_num) m from barrel_db.incentive_payouts_clean x
      join horsegpt_read.ent_stg_hn hn on hn.n = horsegpt_read.ent_norm(x.horse) where x.payout_num > 0 group by 1) x where h.slug = x.slug;
-- stallion owners
insert into horsegpt_read.ent_stg_hp
select e.slug, p.slug, 'stallion_owner', count(*)::int, null, null
from barrel_db.stallion_incentive_enrollment s
join horsegpt_read.ent_stg_enr e on e.n = horsegpt_read.ent_norm(s.stallion) and e.slug is not null
join horsegpt_read.ent_stg_pobs po on po.src='str' and po.role='stallion_owner' and po.skey = horsegpt_read.ent_norm(s.owner_or_nominator)
join horsegpt_read.ent_stg_p0 p on p.c = po.c
group by 1,2;

create table horsegpt_read.ent_horse_person as
select hs as horse_slug, ps as person_slug, role, sum(n)::int n, min(d1) first_date, max(d2) last_date
from horsegpt_read.ent_stg_hp group by hs, ps, role;
create index ent_hp_horse on horsegpt_read.ent_horse_person (horse_slug);
create index ent_hp_person on horsegpt_read.ent_horse_person (person_slug);

update horsegpt_read.ent_horse h set breeder_slug = x.ps from (
  select distinct on (horse_slug) horse_slug, person_slug ps from horsegpt_read.ent_horse_person where role = 'breeder' order by horse_slug, n desc, person_slug) x
where h.slug = x.horse_slug;

-- ent_person
create table horsegpt_read.ent_person as
select p.slug, p.name, p.n as name_norm,
  (select array_agg(distinct r order by r) from (select unnest(coalesce(p.roles,'{}')) r
     union select role from horsegpt_read.ent_horse_person l where l.person_slug = p.slug) q where r is not null) as roles,
  p.city, p.state, p.results, p.money, 0::int as horses, p.sources
from horsegpt_read.ent_stg_p0 p;
update horsegpt_read.ent_person set roles = array['person'] where roles is null or cardinality(roles) = 0;
update horsegpt_read.ent_person p set horses = x.c from (select person_slug, count(distinct horse_slug)::int c from horsegpt_read.ent_horse_person group by 1) x where p.slug = x.person_slug;
alter table horsegpt_read.ent_person add primary key (slug);
create index ent_person_name_pat on horsegpt_read.ent_person (name_norm text_pattern_ops);

-- ============================================================ 10. indexes, stats, grants
create index if not exists ent_horse_name_trgm on horsegpt_read.ent_horse using gin (name_norm gin_trgm_ops);
create index if not exists ent_person_name_trgm on horsegpt_read.ent_person using gin (name_norm gin_trgm_ops);
create index ent_person_roles on horsegpt_read.ent_person using gin (roles);
analyze horsegpt_read.ent_horse; analyze horsegpt_read.ent_person; analyze horsegpt_read.ent_horse_person; analyze horsegpt_read.ent_sale;

create table horsegpt_read.ent_stats (kind text, total bigint);
insert into horsegpt_read.ent_stats
select 'horses', count(*) from horsegpt_read.ent_horse
union all select 'stallions', count(*) from horsegpt_read.ent_horse where sex = 'stallion' or is_sire
union all select 'mares', count(*) from horsegpt_read.ent_horse where sex = 'mare' or is_dam
union all select 'people', count(*) from horsegpt_read.ent_person
union all select 'riders', count(*) from horsegpt_read.ent_person where roles && array['rider','roper']
union all select 'breeders', count(*) from horsegpt_read.ent_person where 'breeder' = any(roles)
union all select 'owners', count(*) from horsegpt_read.ent_person where roles && array['owner','stallion_owner']
union all select 'links', count(*) from horsegpt_read.ent_horse_person
union all select 'sales', count(*) from horsegpt_read.ent_sale
union all select 'source_horse_records', count(*) from horsegpt_read.ent_stg_obs
union all select 'merged_horse_records', (select count(*) from horsegpt_read.ent_stg_obs) - (select count(*) from horsegpt_read.ent_stg_h0)
union all select 'parent_horses_created', count(*) from horsegpt_read.ent_stg_np
union all select 'horses_with_sire_slug', count(*) from horsegpt_read.ent_horse where sire_slug is not null
union all select 'horses_with_dam_slug', count(*) from horsegpt_read.ent_horse where dam_slug is not null
union all select 'barrel_horses', count(*) from horsegpt_read.ent_stg_obs where src = 'barrel'
union all select 'barrel_horses_with_sire', count(*) from horsegpt_read.ent_stg_obs o join horsegpt_read.ent_stg_h0 h on h.c = o.c where o.src='barrel' and h.sire_name is not null
union all select 'barrel_sire_source:'||coalesce(h.sire_source,'none'), count(*) from horsegpt_read.ent_stg_obs o join horsegpt_read.ent_stg_h0 h on h.c = o.c where o.src='barrel' group by h.sire_source
union all select 'person_records', count(*) from horsegpt_read.ent_stg_pobs
union all select 'merged_person_records', (select count(*) from horsegpt_read.ent_stg_pobs) - (select count(*) from horsegpt_read.ent_person);

revoke all on horsegpt_read.ent_horse, horsegpt_read.ent_person, horsegpt_read.ent_horse_person, horsegpt_read.ent_sale, horsegpt_read.ent_stats from anon, authenticated;
-- staging cleanup
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname='horsegpt_read' and tablename like 'ent\_stg\_%' loop
    execute format('drop table if exists horsegpt_read.%I', r.tablename); end loop; end $$;

-- ============================================================ 11. public functions (key-gated, same pattern as horsegpt_results_find)
create or replace function public.horsegpt_entity_search(p_key text, p_q text, p_kind text default null, p_limit int default 40)
returns table(kind text, slug text, name text, detail text, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
declare q text := horsegpt_read.ent_norm(p_q); lim int := least(greatest(coalesce(p_limit,40),1),200);
        k text := lower(nullif(btrim(p_kind),'')); sql text; hsql text := ''; psql text := '';
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if q is null then return; end if;
  if k is null or k in ('horse','stallion','mare') then
    hsql := format($h$select case when h.sex='stallion' or h.is_sire then 'stallion' when h.sex='mare' or h.is_dam then 'mare' else 'horse' end kind,
        h.slug, h.name,
        concat_ws(' · ', h.sex, h.foal_year::text, case when h.sire_name is not null then 'by '||h.sire_name end,
                  case when h.dam_name is not null then 'out of '||h.dam_name end,
                  case when h.offspring > 0 then h.offspring||' offspring' end) detail,
        h.results, h.money, (h.name_norm = $1) ex, h.name_norm nn
      from horsegpt_read.ent_horse h where %s %s$h$,
      '%PRED%',
      case k when 'stallion' then 'and (h.is_sire or h.sex=''stallion'')' when 'mare' then 'and (h.is_dam or h.sex=''mare'')' else '' end);
  end if;
  if k is null or k in ('person','rider','breeder','owner') then
    psql := format($p$select 'person'::text kind, p.slug, p.name,
        concat_ws(' · ', nullif(concat_ws(', ', p.city, p.state),''), array_to_string(p.roles, ', ')) detail,
        p.results, p.money, (p.name_norm = $1) ex, p.name_norm nn
      from horsegpt_read.ent_person p where %s %s$p$,
      '%PRED%',
      case k when 'rider' then 'and p.roles && array[''rider'',''roper'']' when 'breeder' then 'and ''breeder'' = any(p.roles)'
             when 'owner' then 'and p.roles && array[''owner'',''stallion_owner'']' else '' end);
  end if;
  sql := 'with pre as (' ||
         concat_ws(' union all ',
           case when hsql <> '' then '(select * from (' || replace(hsql,'%PRED%','h.name_norm like $1 || ''%''') || ' order by ex desc, h.results desc, h.name_norm limit $2) a)' end,
           case when psql <> '' then '(select * from (' || replace(psql,'%PRED%','p.name_norm like $1 || ''%''') || ' order by ex desc, p.results desc, p.name_norm limit $2) b)' end) ||
         '), con as (' ||
         concat_ws(' union all ',
           case when hsql <> '' then '(select * from (' || replace(hsql,'%PRED%','h.name_norm like ''%'' || $1 || ''%'' and h.name_norm not like $1 || ''%''') || ' order by h.results desc limit $2) c)' end,
           case when psql <> '' then '(select * from (' || replace(psql,'%PRED%','p.name_norm like ''%'' || $1 || ''%'' and p.name_norm not like $1 || ''%''') || ' order by p.results desc limit $2) d)' end) ||
         ' ) select u.kind, u.slug, u.name, u.detail, u.results, u.money from (' ||
         'select pre.*, 0 ph from pre union all select con.*, 1 ph from con where length($1) >= 3 and (select count(*) from pre) < $2) u ' ||
         'order by u.ph, u.ex desc, u.results desc, u.nn limit $2';
  return query execute sql using q, lim;
end $f$;

create or replace function public.horsegpt_entity_horse(p_key text, p_slug text)
returns table(slug text, name text, name_norm text, sex text, breed text, foal_year int, color text, sire_slug text, dam_slug text,
  sire_name text, dam_name text, dam_sire_name text, sire_source text, breeder_slug text, breeder_name text,
  results int, money numeric, sales int, offspring int, is_sire boolean, is_dam boolean, sources jsonb, first_year int, last_year int)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select h.slug, h.name, h.name_norm, h.sex, h.breed, h.foal_year, h.color, h.sire_slug, h.dam_slug,
    coalesce(h.sire_name, sp.name), coalesce(h.dam_name, dp.name), h.dam_sire_name, h.sire_source, h.breeder_slug, bp.name,
    h.results, h.money, h.sales, h.offspring, h.is_sire, h.is_dam, h.sources, h.first_year, h.last_year
  from horsegpt_read.ent_horse h
  left join horsegpt_read.ent_horse sp on sp.slug = h.sire_slug
  left join horsegpt_read.ent_horse dp on dp.slug = h.dam_slug
  left join horsegpt_read.ent_person bp on bp.slug = h.breeder_slug
  where h.slug = p_slug;
end $f$;

create or replace function public.horsegpt_entity_offspring(p_key text, p_slug text, p_limit int default 200)
returns table(slug text, name text, sex text, foal_year int, other_parent_slug text, other_parent_name text, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select c.slug, c.name, c.sex, c.foal_year,
    case when c.sire_slug = p_slug then c.dam_slug else c.sire_slug end,
    case when c.sire_slug = p_slug then coalesce(op.name, c.dam_name) else coalesce(op.name, c.sire_name) end,
    c.results, c.money
  from (select * from horsegpt_read.ent_horse where sire_slug = p_slug union all select * from horsegpt_read.ent_horse where dam_slug = p_slug) c
  left join horsegpt_read.ent_horse op on op.slug = case when c.sire_slug = p_slug then c.dam_slug else c.sire_slug end
  order by c.results desc, c.money desc, c.foal_year desc nulls last, c.name
  limit least(greatest(coalesce(p_limit,200),1),1000);
end $f$;

create or replace function public.horsegpt_entity_horse_people(p_key text, p_slug text)
returns table(role text, slug text, name text, n int, first_date date, last_date date)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select l.role, p.slug, p.name, l.n, l.first_date, l.last_date
  from horsegpt_read.ent_horse_person l join horsegpt_read.ent_person p on p.slug = l.person_slug
  where l.horse_slug = p_slug
  order by case l.role when 'owner' then 1 when 'stallion_owner' then 2 when 'breeder' then 3 else 4 end, l.n desc, p.name
  limit 500;
end $f$;

create or replace function public.horsegpt_entity_sales(p_key text, p_slug text)
returns table(sale_name text, sale_date date, hip text, price numeric, currency text, status text, source_label text, source_url text)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select s.sale_name, s.sale_date, s.hip, s.price, s.currency, s.status, s.source_label, s.source_url
  from horsegpt_read.ent_sale s where s.horse_slug = p_slug
  order by s.sale_date desc nulls last, s.price desc nulls last limit 500;
end $f$;

create or replace function public.horsegpt_entity_person(p_key text, p_slug text)
returns table(slug text, name text, roles text[], city text, state text, results int, money numeric, horses int, sources jsonb)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select p.slug, p.name, p.roles, p.city, p.state, p.results, p.money, p.horses, p.sources
  from horsegpt_read.ent_person p where p.slug = p_slug;
end $f$;

create or replace function public.horsegpt_entity_person_horses(p_key text, p_slug text, p_limit int default 300)
returns table(role text, slug text, name text, sex text, foal_year int, sire_name text, n int, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select l.role, h.slug, h.name, h.sex, h.foal_year, h.sire_name, l.n, h.results, h.money
  from horsegpt_read.ent_horse_person l join horsegpt_read.ent_horse h on h.slug = l.horse_slug
  where l.person_slug = p_slug
  order by h.results desc, h.money desc, l.n desc, h.name
  limit least(greatest(coalesce(p_limit,300),1),1000);
end $f$;

create or replace function public.horsegpt_entity_stats(p_key text)
returns table(kind text, total bigint)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select s.kind, s.total from horsegpt_read.ent_stats s order by s.kind;
end $f$;

do $$ declare f text; begin
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname like 'horsegpt\_entity\_%' loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop; end $$;
