-- Undoes 20261225150300. Saved AI summaries are lost (a new one is written the next time); the add form goes back to a plain title. Earlier published versions of the
-- instructions go too.
drop function if exists horsegpt.day_summary_finish(uuid, date, jsonb);
drop function if exists horsegpt.day_summary_start(uuid, date, text);
drop table if exists horsegpt.day_summaries;
delete from core.node_sources where home_table = 'day_summaries';
delete from horsegpt.prompts where key = 'today.summary';
delete from horsegpt.setting_definitions where key in ('daysheet_ai_summary_on', 'daysheet_ai_summary_per_day', 'daysheet_ai_summary_lines', 'daysheet_ai_summary_items',
  'daysheet_ai_summary_min_items', 'daysheet_ai_summary_rest_minutes', 'daysheet_reminder_types');
delete from horsegpt.system_settings where key in ('daysheet_ai_summary_on', 'daysheet_ai_summary_per_day', 'daysheet_ai_summary_lines', 'daysheet_ai_summary_items',
  'daysheet_ai_summary_min_items', 'daysheet_ai_summary_rest_minutes', 'daysheet_reminder_types');
