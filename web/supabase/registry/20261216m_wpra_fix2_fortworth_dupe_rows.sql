-- Fix 2: WPRA's Fort Worth 2026 Bracket 1 Round 2 list prints every placer twice; the second copy shows $17.86/$17.85
-- (a $125 split by 7). WPRA's official standings do not count it (Beisel + Lockhart were exactly $17.86 over).
-- Remove the extra copy only where the same rider has a real row in the same go.
-- Undo: \copy barrel_db.wpra_placings (season,wpra_rodeo_id,rodeo_label,city,state,start_date,end_date,sanction_kind,class_name,go_label,place,rider,rider_norm,horse,time_sec,payoff,points,overlap_prca_api,source_url,source_file) from '/Users/superandy/equine_load/backups/wpra_placings_22113_1786_rows_pre_fix2.csv' csv header
\copy (select p.* from barrel_db.wpra_placings p where p.wpra_rodeo_id='22113' and p.class_name='Bracket 1 (Barrels)' and p.go_label='Round 2' and p.payoff in (17.85,17.86) and exists (select 1 from barrel_db.wpra_placings q where q.wpra_rodeo_id=p.wpra_rodeo_id and q.class_name=p.class_name and q.go_label=p.go_label and q.rider_norm=p.rider_norm and q.payoff>p.payoff)) to '/Users/superandy/equine_load/backups/wpra_placings_22113_1786_rows_pre_fix2.csv' csv header
begin;
delete from barrel_db.wpra_placings p where p.wpra_rodeo_id='22113' and p.class_name='Bracket 1 (Barrels)' and p.go_label='Round 2' and p.payoff in (17.85,17.86)
  and exists (select 1 from barrel_db.wpra_placings q where q.wpra_rodeo_id=p.wpra_rodeo_id and q.class_name=p.class_name and q.go_label=p.go_label and q.rider_norm=p.rider_norm and q.payoff>p.payoff);
commit;
