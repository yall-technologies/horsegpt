-- Names the reader of each source that got one, so the hourly pull reads it when it is due.
-- Turns on Canadian Pro Rodeo, the only one of the seven that was off, and no other source.
-- Run it only once the readers' code is on main.
-- First the column that says whether a class was closed as results or left open by its office; the Equipe reader needs it.
alter table if exists raw.equipe_starts add column if not exists section_state text;

update pipeline.sources s
set client_module = r.reader, updated_at = now()
from (values
  ('better_barrel_races', 'better_barrel_races'),
  ('cpra', 'cpra'),
  ('ebarrelracing', 'ebarrelracing'),
  ('equipe_online', 'equipe'),
  ('pbr_global', 'pbr'),
  ('stockyard', 'stockyard'),
  ('ustrc', 'ustrc')
) as r (slug, reader)
where s.slug = r.slug and s.client_module is distinct from r.reader;

update pipeline.sources set enabled = true, updated_at = now() where slug = 'cpra' and not enabled;
