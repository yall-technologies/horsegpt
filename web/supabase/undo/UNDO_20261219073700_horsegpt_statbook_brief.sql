-- Undo for migrations/20261219073700_horsegpt_statbook_brief.sql (StatBook daily brief).
-- Removes the two settings and the seeded results.brief prompt version 1 only if an admin never published another.

delete from horsegpt.system_settings where key in ('results_brief_lines', 'results_brief_hours');
delete from horsegpt.prompts p where p.key = 'results.brief' and p.version = 1
  and not exists (select 1 from horsegpt.prompts q where q.key = 'results.brief' and q.version > 1);
