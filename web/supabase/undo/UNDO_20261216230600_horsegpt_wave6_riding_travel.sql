-- Undo for 20261216230600_horsegpt_wave6_riding_travel.sql. Drops only what that file added.
-- settings_get goes back to the version without units (from 20261216100000_horsegpt_chat_support.sql).
drop table if exists horsegpt.ai_reviews, horsegpt.barn_cameras, horsegpt.travel_stops, horsegpt.arena_designs,
  horsegpt.training_plans, horsegpt.rider_goals;
drop function if exists horsegpt.guard_travel_stop_limit();
drop function if exists horsegpt.emergency_contacts_list(), horsegpt.emergency_contact_save(text, text, text, uuid),
  horsegpt.emergency_contact_remove(uuid);
drop table if exists horsegpt_lockbox.emergency_contacts;
alter table horsegpt.training_logs drop column if exists splits_ms, drop column if exists source, drop column if exists event_name;
drop function if exists horsegpt.settings_get();
create function horsegpt.settings_get()
returns table (custom_instructions text, memory_on boolean, default_job text, sources text[], mode text, language text,
               voice text, read_aloud boolean, look text, morning_news boolean)
language sql stable security definer set search_path = '' as $$
  select s.custom_instructions, coalesce(s.memory_on, true), coalesce(s.default_job, 'quick'),
         coalesce(s.sources, array['web', 'registry', 'records']::text[]), coalesce(s.mode, 'auto'), s.language,
         s.voice, coalesce(s.read_aloud, false), coalesce(s.look, 'light'), coalesce(s.morning_news, false)
  from (select horsegpt_lockbox.my_link() as l) me
  left join horsegpt_lockbox.user_settings s on s.link_id = me.l
  where me.l is not null;
$$;
revoke all on function horsegpt.settings_get() from public, anon;
grant execute on function horsegpt.settings_get() to authenticated;
-- settings_set: re-run its definition from 20261216100000_horsegpt_chat_support.sql, then:
alter table horsegpt_lockbox.user_settings drop column if exists units;
