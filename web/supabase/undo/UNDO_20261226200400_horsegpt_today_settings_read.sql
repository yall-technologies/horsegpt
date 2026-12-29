-- Undoes 20261226200400. Members can again read every DaySheet settings row, including owner-only ones.
drop policy if exists system_settings_daysheet_select on horsegpt.system_settings;
create policy system_settings_daysheet_select on horsegpt.system_settings
  for select to authenticated
  using (key like 'daysheet_%' and horsegpt.is_member());
