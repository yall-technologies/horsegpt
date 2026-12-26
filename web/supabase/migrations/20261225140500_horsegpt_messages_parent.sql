-- A linked parent sees every kind of chat a child is in, deleted messages included, and can turn private messages or group chats off. Every look is written down.
-- Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261225140500_horsegpt_messages_parent.sql
create or replace function horsegpt.guardian_msg_chats(p_teen uuid) returns table (chat uuid, kind text, title text, last_at timestamptz, messages int)
language plpgsql stable security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select t.id, case when t.page_id is null and t.page_link is null then 'direct' else 'page' end,
           coalesce((select p.name from horsegpt.profiles p where p.id = t.page_id and t.page_link is distinct from v_t) || ' (page), ', '')
             || coalesce((select a.first_name || ' ' || a.last_name from horsegpt_lockbox.dm_members o join horsegpt.accounts a on a.user_id = horsegpt.user_of_link(o.link_id)
                           where o.thread_id = t.id and o.link_id <> v_t limit 1), 'A closed account'),
           t.last_message_at, (select count(*)::int from horsegpt_lockbox.dm_messages d where d.thread_id = t.id)
      from horsegpt_lockbox.dm_members m join horsegpt_lockbox.dm_threads t on t.id = m.thread_id where m.link_id = v_t
    union all
    select g.id, 'group', g.name, (select max(d.created_at) from horsegpt_lockbox.group_messages d where d.group_id = g.id),
           (select count(*)::int from horsegpt_lockbox.group_messages d where d.group_id = g.id)
      from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id where m.user_id = p_teen and m.status = 'active'
    union all
    select p.id, 'barn', p.name, (select max(d.created_at) from horsegpt.barn_messages d where d.barn_id = p.id and d.to_user_id is null),
           (select count(*)::int from horsegpt.barn_messages d where d.barn_id = p.id and d.to_user_id is null)
      from horsegpt.profiles p where p.id in (select b.barn_id from horsegpt.barn_members b where b.user_id = p_teen) and horsegpt._barn_access(p_teen, p.id, 'team')
    order by 4 desc nulls last;
end $$;

create or replace function horsegpt.guardian_msg_list(p_teen uuid, p_chat uuid, p_before timestamptz default null, p_limit int default 100)
returns table (id uuid, from_teen boolean, sender_name text, body text, attachments jsonb, card jsonb, created_at timestamptz, removed boolean, edited_at timestamptz, earlier jsonb)
language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_kind text := horsegpt._msg_kind(p_teen, p_chat);
begin
  if v_t is null or v_kind is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref) values (horsegpt_lockbox.my_link(), v_t, 'chat', p_chat);
  return query
    select q.id, q.link = v_t, coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(q.link)), 'A closed account'),
           case when x.no_text then null else q.body end, case when q.files = '[]'::jsonb then coalesce(x.attachments, '[]'::jsonb) else q.files end, coalesce(x.card, q.card), q.at,
           q.gone or x.deleted_at is not null, x.edited_at,
           q.before || coalesce((select jsonb_agg(e.body order by e.replaced_at) from horsegpt_lockbox.msg_edits e where e.message_id = q.id), '[]'::jsonb)
      from (select d.id, d.sender_link as link, d.body, d.attachments as files, d.card, d.created_at as at, d.hidden_at is not null as gone, '[]'::jsonb as before from horsegpt_lockbox.dm_messages d
             where v_kind in ('direct', 'page') and d.thread_id = p_chat
            union all select d.id, d.sender_link, d.body, '[]'::jsonb, null, d.created_at, d.hidden_at is not null, '[]'::jsonb from horsegpt_lockbox.group_messages d where v_kind = 'group' and d.group_id = p_chat
            union all select d.id, horsegpt._msg_link(d.sender_id), d.body, '[]'::jsonb, null, d.created_at, d.hidden_at is not null, '[]'::jsonb from horsegpt.barn_messages d
             where v_kind = 'barn' and d.barn_id = p_chat and d.to_user_id is null
            union all select r.message_id, r.sender_link, r.body, r.attachments, null, r.created_at, true, r.earlier from horsegpt_lockbox.msg_removed r
             where r.chat = p_chat and (r.to_user is null or r.to_user = p_teen or r.sender_link = v_t)) q
      left join horsegpt_lockbox.msg_extras x on x.message_id = q.id
     where q.at < coalesce(p_before, 'infinity'::timestamptz)
     order by q.at desc limit greatest(1, least(coalesce(p_limit, 100), 300));
end $$;

create or replace function horsegpt.guardian_msg_rules(p_teen uuid) returns table (private_off boolean, groups_off boolean, set_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query select coalesce(r.private_off, false), coalesce(r.groups_off, false), r.set_at
    from (select 1) one left join horsegpt_lockbox.minor_message_rules r on r.minor_link = v_t;
end $$;

create or replace function horsegpt.guardian_msg_rules_set(p_teen uuid, p_private_off boolean, p_groups_off boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can change this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.minor_message_rules (minor_link, private_off, groups_off, set_by) values (v_t, coalesce(p_private_off, false), coalesce(p_groups_off, false), horsegpt_lockbox.my_link())
    on conflict (minor_link) do update set private_off = excluded.private_off, groups_off = excluded.groups_off, set_by = excluded.set_by, set_at = now();
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'message rules');
  perform horsegpt.notify(p_teen, 'safety', 'parent_message_rules', case when p_private_off or p_groups_off then 'Your parent changed who you can message' else 'Your parent turned your messages back on' end,
                          null, '/messages', horsegpt.user_of_link(horsegpt_lockbox.my_link()), null, null);
end $$;

-- Who may call them
revoke all on function horsegpt.guardian_msg_chats(uuid), horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int), horsegpt.guardian_msg_rules(uuid), horsegpt.guardian_msg_rules_set(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function horsegpt.guardian_msg_chats(uuid), horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int), horsegpt.guardian_msg_rules(uuid), horsegpt.guardian_msg_rules_set(uuid, boolean, boolean) to authenticated;
