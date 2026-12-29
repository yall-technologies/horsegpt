-- Members may read DaySheet rows that are not owner-only. New Today rows are owner-only, so a member cannot read them.
-- daysheet_coggins_months was already on main and is the 17th DaySheet key a member already sees; it stays readable.
-- Admins still read every settings row through the admin policy. Additive.
-- Undo: supabase/undo/UNDO_20261226200400_horsegpt_today_settings_read.sql
drop policy if exists system_settings_daysheet_select on horsegpt.system_settings;
create policy system_settings_daysheet_select on horsegpt.system_settings
  for select to authenticated
  using (key like 'daysheet_%' and horsegpt.is_member() and (not owner_only or key = 'daysheet_coggins_months'));
