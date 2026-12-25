-- Puts back what the sources had before: no reader for six of them, and cpra switched off again.
-- raw.equipe_starts keeps its section_state column: dropping it would lose what was read, and nothing else uses it.
update pipeline.sources
set client_module = null, updated_at = now()
where slug in ('better_barrel_races', 'ebarrelracing', 'equipe_online', 'pbr_global', 'stockyard', 'ustrc');

update pipeline.sources set enabled = false, updated_at = now() where slug = 'cpra';
