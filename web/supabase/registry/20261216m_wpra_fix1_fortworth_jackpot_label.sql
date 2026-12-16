-- Fix 1: Fort Worth 2026 (WPRA rodeo 22113) Semi-Final 1 + Finals were saved as 'Jackpot' because WPRA's
-- January results page labels that block "Jackpot"; the February page (and the official standings) count them as Rodeo.
-- Undo: update barrel_db.wpra_placings set sanction_kind='Jackpot', rodeo_label='Fort Worth, TX 01/23/2026 - 02/07/2026 Jackpot'
--       where wpra_rodeo_id='22113' and rodeo_label='Fort Worth, TX 01/23/2026 - 02/07/2026 Rodeo' and class_name in (<the 16 rows in the backup csv>);
\copy (select * from barrel_db.wpra_placings where wpra_rodeo_id='22113' and sanction_kind='Jackpot') to '/Users/superandy/equine_load/backups/wpra_placings_22113_jackpot_rows_pre_fix1.csv' csv header
begin;
update barrel_db.wpra_placings set sanction_kind='Rodeo', rodeo_label=replace(rodeo_label,' Jackpot',' Rodeo')
 where wpra_rodeo_id='22113' and sanction_kind='Jackpot';
commit;
