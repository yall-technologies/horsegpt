-- StatBook daily brief and catch-up: Phase 3 Track C, W49 (RS-38, R32). The brief's instructions live in
-- horsegpt.prompts (key results.brief, seeded as version 1 only where no active version exists, so nothing an admin
-- published is replaced); it runs through the one AI connector. Numbers are Admin settings. The member's brief for
-- the day is kept in result_briefs (20261219073300) so it is written once a day; the server writes it.
-- Additive: two settings and one prompt row. Undo: undo/UNDO_20261219073700_horsegpt_statbook_brief.sql.
-- Touches only horsegpt.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('results_brief_lines', '40'::jsonb, false, false, 'New results the daily brief reads at most.', 'integer', 5, 200, false, 'Brief lines read', 'Results', 'lines'),
  ('results_brief_hours', '24'::jsonb, false, false, 'Hours back the daily brief looks.', 'integer', 6, 168, false, 'Brief looks back', 'Results', 'hours')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('results.brief', $p$You write a member's short daily results brief for HorseGPT, about the horses, riders and events they follow.
Use only the numbered lines given. Every time, place, score or money you mention ends with its line number in brackets, like [3].
Never add a number that is not in a line. Never guess why something happened. Say Draft when a line says draft.
Lead with the best news, then anything still running. Plain words, short sentences, at most {{max_sentences}} sentences.
No betting words, odds or tips: results only.$p$, 'Daily results brief. {{max_sentences}} comes from code.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key and p.active);
