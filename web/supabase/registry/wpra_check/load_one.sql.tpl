create temp table off_raw(tb text, rank int, name text, hometown text, money numeric, rodeos int);
\copy off_raw from '/Users/superandy/equine_load/wpra_penny/official_@Y@.csv' csv header
begin;
delete from barrel_db.wpra_world_standings where season = @Y@;
insert into barrel_db.wpra_world_standings
select distinct on (rank, nm) @Y@, rank, nm, null, hometown, money, rodeos, name ~ '\(R\)', '@URL@', '@AT@'
from (select *, trim(regexp_replace(name, '\((G|R)\)', '', 'g')) nm from off_raw) o order by rank, nm;
update barrel_db.wpra_world_standings s set rider_norm = coalesce(
  (select p.rider_norm from barrel_db.wpra_placings p where p.rider = s.name and p.rider_norm is not null limit 1),
  trim(regexp_replace(lower(s.name), '[^a-z ]', '', 'g')))
where s.season = @Y@;
commit;
select @Y@ season, count(*) rows, count(distinct rider_norm) riders, sum(money) total from barrel_db.wpra_world_standings where season = @Y@;
