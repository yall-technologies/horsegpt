begin;
-- HorseGPT business directory: non-horse listings -> "Other business" (yalls-backend). 2026-12-16.
-- Rule from checklist Handoffs row 39 (fresh-100 misses of 20261216i): hotels, casinos, wedding venues, music acts,
-- weigh stations, veterans groups and beef/cattle farms with NO horse words become main_type 'other'.
-- There is no livestock type; none is added.
--
-- PLAIN-ENGLISH RULE
--   Horse words = horse(s), horseback, equine, equestrian, riding, stable, tack, saddle, farrier, rodeo, pony, barrel
--   racing, roping, reining, dressage, polo, foal, stallion, mare, hoof, carriage, boarding, trail ride, sleigh/wagon/hay
--   ride, racing, racetrack, downs, jockey, thoroughbred. Looked for in: name (a brand idiom like "Iron Horse" does
--   not count), first 400 characters of the description, website title + meta (website title is skipped for music and
--   entertainment types, e.g. a band site titled "Behind the Horse").
--   Moved to Other when there are no horse words AND one of:
--     a) Google's first type is hotel, resort hotel, motel, casino, wedding venue/service/chapel/planner, weigh
--        station, live music venue, music..., ...entertainment..., veterans...; or cattle farm / farming and cattle
--        raising. Hotels/resorts/motels with "ranch" or "dude" in the name stay guest ranches (dude ranches).
--     b) the name is a veterans group (Marine Corps League, American Legion, VFW, AMVETS, DAV);
--     c) a farm/ranch/breeder/guest ranch/lessons/rescue/unsure listing whose description or website says beef,
--        Angus, Hereford, Wagyu, Brangus, cow-calf, feeder or stocker cattle (stores, vets, barns are not touched).
--   Moved rows: type_tags, services, disciplines and breeds are emptied (they came from the wrong horse type);
--   type_basis says why. listing_type gets the same main_type.
--
-- BACKUP: horsegpt_read.businesses_bak_20261216j + listing_type_bak_20261216j (whole tables), and the per-row old
--   values in horsegpt_read.fix_20261216j. UNDO: UNDO_20261216j_directory_non_horse_other.sql
-- Run: as one transaction (MCP execute_sql or psql -1 -f).

set local statement_timeout = '10min';

create table horsegpt_read.businesses_bak_20261216j as select * from horsegpt_read.businesses;
revoke all on horsegpt_read.businesses_bak_20261216j from public, anon, authenticated;
create table horsegpt_read.listing_type_bak_20261216j as select * from horsegpt_read.listing_type;
revoke all on horsegpt_read.listing_type_bak_20261216j from public, anon, authenticated;

create table horsegpt_read.fix_20261216j as
with x as (
  select b.listing_id, b.name, b.main_type, b.type_tags, b.type_basis, b.services, b.disciplines, b.breeds,
         lower(coalesce(b.type_label, '')) as gt,
         regexp_replace(coalesce(b.name, ''), '\m(iron|crazy|dark|black|white|red|steel|trojan|pale|war|sea|rocking|hobby|mad|lone|copper|silver|blue|flying|galloping|stalking|charging|high)\s+horses?\M', ' ', 'gi')
           || ' ' || left(coalesce(b.description, ''), 400) || ' ' || coalesce(s.meta, '') as txt,
         coalesce(s.title, '') as title,
         coalesce(b.description, '') || ' ' || coalesce(s.title, '') || ' ' || coalesce(s.meta, '') as about
    from horsegpt_read.businesses b
    left join horsegpt_read.listing_site s using (listing_id)
   where b.main_type not in ('other', 'non_horse')
), y as (
  select x.*,
         (case when gt ~ '(music|entertainment)' then txt else txt || ' ' || title end)
           ~* '\m(horses?|horseback|horsemanship|equine|equestrian|riding|stables?|tack|saddle\w*|farrier|rodeo|pony|ponies|barrel rac\w*|roping|reining|dressage|polo|foals?|stallions?|mares?|hoof|carriage|boarding|trail rides?|sleigh|wagon rides?|hay ?rides?|hippotherap\w*|racing|race ?track|racecourse|downs|jockey\w*|thoroughbreds?|quarter horses?)\M' as horse_words
    from x
)
select listing_id, name, main_type as old_main_type, type_tags as old_type_tags, type_basis as old_type_basis,
       services as old_services, disciplines as old_disciplines, breeds as old_breeds,
       case
         when gt ~ '^(hotel|resort hotel|hotel resort|motel)$' and name ~* '\m(ranch\w*|dude)\M' then null
         when gt ~ '^(hotel|resort hotel|hotel resort|motel|casino|casino hotel|wedding .*|weigh station|live music venue|music.*|.*entertainment.*|veterans.*|cattle farm|farming and cattle raising|beef .*)$'
           then 'google:' || gt || ' (no horse words)'
         when name ~* '\m(marine corps league|american legion|vfw|veterans of foreign wars|amvets|disabled american veterans)\M'
           then 'veterans group (no horse words)'
         when main_type in ('farm_ranch', 'breeder', 'guest_ranch', 'lessons', 'rescue', 'unsure')
              and about ~* '\m(beef|angus|hereford|wagyu|brangus|cow-calf|feeder cattle|stocker cattle)\M'
           then 'beef or cattle farm (no horse words)'
       end as new_basis
  from y
 where not horse_words;
delete from horsegpt_read.fix_20261216j where new_basis is null;
alter table horsegpt_read.fix_20261216j add primary key (listing_id);
revoke all on horsegpt_read.fix_20261216j from public, anon, authenticated;

update horsegpt_read.businesses b
   set main_type = 'other', type_tags = '{}', type_basis = f.new_basis, services = '{}', disciplines = '{}', breeds = '{}'
  from horsegpt_read.fix_20261216j f where f.listing_id = b.listing_id;

update horsegpt_read.listing_type l
   set main_type = 'other', type_tags = '{}', type_basis = f.new_basis, type_score = 0, typed_at = now()
  from horsegpt_read.fix_20261216j f where f.listing_id = l.listing_id;
create temp table dry_moves as select new_basis, old_main_type from horsegpt_read.fix_20261216j;
create temp table dry_after as select count(*) filter (where main_type='other') n_other from horsegpt_read.businesses;
-- UNDO for 20261216j_directory_non_horse_other.sql: puts back the old type, tags, services, disciplines and breeds
-- of every moved listing (from horsegpt_read.fix_20261216j), then drops the log. Backups *_bak_20261216j are kept.
update horsegpt_read.businesses b
   set main_type = f.old_main_type, type_tags = f.old_type_tags, type_basis = f.old_type_basis,
       services = f.old_services, disciplines = f.old_disciplines, breeds = f.old_breeds
  from horsegpt_read.fix_20261216j f where f.listing_id = b.listing_id;
update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216j k, horsegpt_read.fix_20261216j f
 where k.listing_id = l.listing_id and f.listing_id = l.listing_id;
drop table horsegpt_read.fix_20261216j;
do $$ declare d1 bigint; d2 bigint; m bigint; o bigint; o0 bigint; begin
 select count(*) into d1 from (select listing_id,main_type,type_tags,type_basis,services,disciplines,breeds from horsegpt_read.businesses
   except select listing_id,main_type,type_tags,type_basis,services,disciplines,breeds from horsegpt_read.businesses_bak_20261216j) z;
 select count(*) into d2 from (select * from horsegpt_read.listing_type except select * from horsegpt_read.listing_type_bak_20261216j) z;
 select count(*) into m from dry_moves; select n_other into o from dry_after;
 select count(*) into o0 from horsegpt_read.businesses where main_type='other';
 raise exception 'DRYRUN moved=% other_before=% other_after=% diffs_after_undo businesses=% listing_type=% | %', m, o0, o, d1, d2,
   (select string_agg(new_basis||' x'||n, '; ') from (select regexp_replace(new_basis,' \(no horse words\)','') new_basis, count(*) n from dry_moves group by 1 order by 2 desc) q);
end $$;
rollback;
