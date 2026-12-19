-- Messages (BarnLine) change file for build package W26: call recap with everyone's yes (BarnLine spec v2, B-040,
-- DB change M12 call_recaps).
--   1. A recap is made only when EVERY person who joined the call said yes (call_recap_consents). Anyone can say no
--      at any time; a no stops new lines at once. call_recap_ready(call) is the one test.
--   2. While the call is live and everyone agreed, each phone sends its own speaker's words (call_recap_lines: who and
--      what, nothing else). Audio is never sent or kept.
--   3. After the call, a participant asks for the recap: the server reads the lines (call_recap_text), the AI connector
--      writes a summary and to-dos (prompt messages.call_recap, editable in Admin), and call_recap_save keeps them.
--      Only people who were on the call read it (call_recap_get). Recaps and lines are lockbox data and are never used
--      for AI training (the training views read no call_* table).
--   4. To-dos can go to Barn Manager through its door in Phase 4 (each to-do keeps an empty barn_task_ref).
--   Switch messages_call_recap_on.
-- Undo: undo/UNDO_20261219125000_horsegpt_messages_call_recap.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.call_recap_lines (
  id bigint generated always as identity primary key,
  call_id uuid not null references horsegpt_lockbox.call_sessions (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  at timestamptz not null default now(),
  text text not null check (char_length(btrim(text)) between 1 and 2000));
create index if not exists call_recap_lines_call on horsegpt_lockbox.call_recap_lines (call_id, at);
alter table horsegpt_lockbox.call_recap_lines enable row level security;
revoke all on horsegpt_lockbox.call_recap_lines from public, anon, authenticated;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_call_recap_on', true, true, 'Messages: off hides "Recap this call". Recaps already made stay readable to the people on the call.')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('messages.call_recap', $p$You write the recap of a call between horse people for HorseGPT.
You get the words each person said, in order. Write a short summary in plain words (two to five sentences), then the to-dos:
things someone said they or another person will do (call the farrier Tuesday, order hay, book the trailer).
Keep names, horse names, numbers, dates and times exactly as said. Do not invent anything that was not said.
Reply with JSON only: {"summary": "<summary>", "todos": [{"text": "<to-do>", "who": "<name or empty>", "when": "<when or empty>"}]}.$p$,
   'Messages W26: call recap. Runs only when everyone on the call agreed.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key);

-- Everyone who joined has said yes (and there was at least one other person).
create function horsegpt.call_recap_ready(p_call uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_call_recap_on')
     and (select count(*) from horsegpt_lockbox.call_participants p where p.call_id = p_call) >= 2
     and not exists (select 1 from horsegpt_lockbox.call_participants p
                     where p.call_id = p_call
                       and not exists (select 1 from horsegpt_lockbox.call_recap_consents c where c.call_id = p_call and c.link_id = p.link_id));
$$;
alter function horsegpt.call_recap_ready(uuid) owner to postgres;
revoke all on function horsegpt.call_recap_ready(uuid) from public, anon, authenticated;

-- Was I on this call?
create function horsegpt.call_was_on(p_call uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.call_participants p where p.call_id = p_call and p.link_id = horsegpt_lockbox.my_link());
$$;
alter function horsegpt.call_was_on(uuid) owner to postgres;
revoke all on function horsegpt.call_was_on(uuid) from public, anon, authenticated;

-- Say yes or no to a recap (no also stops new lines at once).
create function horsegpt.call_recap_consent(p_call uuid, p_yes boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null or not horsegpt.call_was_on(p_call) then raise exception 'Call not found' using errcode = '42501'; end if;
  if p_yes then
    insert into horsegpt_lockbox.call_recap_consents (call_id, link_id) values (p_call, v_me) on conflict do nothing;
  else
    delete from horsegpt_lockbox.call_recap_consents where call_id = p_call and link_id = v_me;
  end if;
end $$;
alter function horsegpt.call_recap_consent(uuid, boolean) owner to postgres;
revoke all on function horsegpt.call_recap_consent(uuid, boolean) from public, anon;
grant execute on function horsegpt.call_recap_consent(uuid, boolean) to authenticated, service_role;

create function horsegpt.call_recap_status(p_call uuid)
  returns table (agreed integer, people integer, mine boolean, ready boolean, made boolean)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.call_was_on(p_call) then raise exception 'Call not found' using errcode = '42501'; end if;
  return query
  select (select count(*)::int from horsegpt_lockbox.call_recap_consents c where c.call_id = p_call),
         (select count(*)::int from horsegpt_lockbox.call_participants p where p.call_id = p_call),
         exists (select 1 from horsegpt_lockbox.call_recap_consents c where c.call_id = p_call and c.link_id = horsegpt_lockbox.my_link()),
         horsegpt.call_recap_ready(p_call),
         exists (select 1 from horsegpt_lockbox.call_recaps r where r.call_id = p_call);
end $$;
alter function horsegpt.call_recap_status(uuid) owner to postgres;
revoke all on function horsegpt.call_recap_status(uuid) from public, anon;
grant execute on function horsegpt.call_recap_status(uuid) to authenticated, service_role;

-- My own words, during the live call, only while everyone agrees.
create function horsegpt.call_recap_add(p_call uuid, p_text text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if not exists (select 1 from horsegpt_lockbox.call_participants p join horsegpt_lockbox.call_sessions s on s.id = p.call_id
                 where p.call_id = p_call and p.link_id = v_me and p.left_at is null and s.ended_at is null) then
    raise exception 'Call not found' using errcode = '42501';
  end if;
  if not horsegpt.call_recap_ready(p_call) then raise exception 'HG_RECAP_NO: not everyone agreed to a recap' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.call_recap_lines (call_id, link_id, text) values (p_call, v_me, btrim(p_text));
end $$;
alter function horsegpt.call_recap_add(uuid, text) owner to postgres;
revoke all on function horsegpt.call_recap_add(uuid, text) from public, anon;
grant execute on function horsegpt.call_recap_add(uuid, text) to authenticated, service_role;

-- The words for the AI to summarize (people on the call only, after it ended, still with everyone's yes).
create function horsegpt.call_recap_text(p_call uuid) returns table (name text, text text)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.call_was_on(p_call) or not horsegpt.call_recap_ready(p_call)
     or exists (select 1 from horsegpt_lockbox.call_sessions s where s.id = p_call and s.ended_at is null) then
    raise exception 'HG_RECAP_NO: not everyone agreed to a recap' using errcode = '42501';
  end if;
  return query select horsegpt.safe_name(horsegpt.user_of_link(l.link_id)), l.text
    from horsegpt_lockbox.call_recap_lines l where l.call_id = p_call order by l.at, l.id;
end $$;
alter function horsegpt.call_recap_text(uuid) owner to postgres;
revoke all on function horsegpt.call_recap_text(uuid) from public, anon;
grant execute on function horsegpt.call_recap_text(uuid) to authenticated, service_role;

create function horsegpt.call_recap_save(p_call uuid, p_summary text, p_todos jsonb) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.call_recap_ready(p_call) then  -- server only: the app checked the caller was on the call (call_recap_text)
    raise exception 'HG_RECAP_NO: not everyone agreed to a recap' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_todos, '[]'::jsonb)) <> 'array' then raise exception 'HG_BAD_TODOS' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.call_recaps (call_id, transcript, summary, todos)
  -- Names as every participant may see them: a minor shows as 'Young rider' + initials (the server has no viewer).
  values (p_call, (select string_agg(coalesce(case when a.adult_on > current_date then 'Young rider ' || horsegpt.initials(a.first_name, a.last_name)
                                                   else horsegpt.display_name(a.user_id) end, 'Someone') || ': ' || l.text, chr(10) order by l.at, l.id)
                     from horsegpt_lockbox.call_recap_lines l
                     left join horsegpt.accounts a on a.user_id = horsegpt.user_of_link(l.link_id)
                    where l.call_id = p_call),
          left(btrim(coalesce(p_summary, '')), 4000),
          (select coalesce(jsonb_agg(t || jsonb_build_object('barn_task_ref', null)), '[]'::jsonb) from jsonb_array_elements(coalesce(p_todos, '[]'::jsonb)) t))
  on conflict (call_id) do nothing;
end $$;
alter function horsegpt.call_recap_save(uuid, text, jsonb) owner to postgres;
revoke all on function horsegpt.call_recap_save(uuid, text, jsonb) from public, anon;
revoke all on function horsegpt.call_recap_save(uuid, text, jsonb) from authenticated;
-- Server only, so the saved summary and to-dos are the AI's, never text a participant typed in first.
grant execute on function horsegpt.call_recap_save(uuid, text, jsonb) to service_role;

create function horsegpt.call_recap_get(p_call uuid) returns table (summary text, todos jsonb, transcript text, created_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.call_was_on(p_call) then raise exception 'Call not found' using errcode = '42501'; end if;
  return query select r.summary, r.todos, r.transcript, r.created_at from horsegpt_lockbox.call_recaps r where r.call_id = p_call;
end $$;
alter function horsegpt.call_recap_get(uuid) owner to postgres;
revoke all on function horsegpt.call_recap_get(uuid) from public, anon;
grant execute on function horsegpt.call_recap_get(uuid) to authenticated, service_role;
