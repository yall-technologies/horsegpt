-- Puts back what the sources had before: no reader for six of them, and cpra's name as it was.
update pipeline.sources
set client_module = null, updated_at = now()
where slug in ('better_barrel_races', 'ebarrelracing', 'equipe_online', 'pbr_global', 'stockyard', 'ustrc');
