-- UUID layer, part 9 (Dec 19 2026): turn the 1,024 automatic score links for SGP horses into suggestions.
-- Before part 8, link_sgp_horses tied an SGP horse to one of ours on a top candidate score (95.0-95.2%).
-- The settled rule (Kinnon, Dec 19 17:58) is that only exact keys link on their own until about 500 checked
-- pairs prove the line. This file backs those rows up, puts each on the review list as a suggestion with its
-- percent, adds the horse to the waiting list, and removes the link. Registration-number links and new horses
-- stay. Run after part 8. Removes live rows, so it needs Kinnon's yes. Undo: UNDO_20261219_ident_9_score_links.sql.
create table if not exists ident.bak_20261219_sgp_score_links as
  select * from ident.source_ids where kind = 'horse' and system = 'sgp_horse' and method = 'candidate score';

do $$
begin
  if exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse'
             and s.method = 'candidate score' and not exists (select 1 from ident.bak_20261219_sgp_score_links b
             where b.source_key = s.source_key and b.thing_uuid = s.thing_uuid)) then
    raise exception 'a link to be moved is not in the backup; stopping';
  end if;
end $$;

insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
select 'horse', 'sgp_horse:' || b.source_key, b.thing_uuid::text, b.score,
       'top candidate score (suggested until the line is proven)', 'review'
from ident.bak_20261219_sgp_score_links b
on conflict (kind, left_ref, right_ref) do update set status = 'review', score = excluded.score, method = excluded.method
  where pipeline.match_candidates.status = 'auto_linked';
insert into ident.source_waiting (kind, system, source_key, label, reason)
select 'horse', 'sgp_horse', b.source_key, t.label, 'top score suggested, not linked: waits for review'
from ident.bak_20261219_sgp_score_links b join ident.things t on t.thing_uuid = b.thing_uuid
on conflict do nothing;
delete from ident.source_ids s using ident.bak_20261219_sgp_score_links b
 where s.kind = 'horse' and s.system = 'sgp_horse' and s.method = 'candidate score'
   and s.source_key = b.source_key and s.thing_uuid = b.thing_uuid;
