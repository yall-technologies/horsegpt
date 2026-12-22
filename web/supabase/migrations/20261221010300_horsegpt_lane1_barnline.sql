-- Lane 1 BarnLine private threads. Additive.
-- Undo: supabase/undo/UNDO_20261221010300_horsegpt_lane1_barnline.sql

create table if not exists horsegpt.barnline_threads (
  id uuid primary key default gen_random_uuid(),
  member_a uuid not null,
  member_b uuid not null,
  created_at timestamptz not null default now(),
  unique (member_a, member_b)
);
create index if not exists idx_barnline_threads_a on horsegpt.barnline_threads (member_a);
create index if not exists idx_barnline_threads_b on horsegpt.barnline_threads (member_b);
alter table horsegpt.barnline_threads enable row level security;
alter table horsegpt.barnline_threads force row level security;
drop policy if exists barnline_threads_party on horsegpt.barnline_threads;
create policy barnline_threads_party on horsegpt.barnline_threads
  for select to authenticated
  using (member_a = (select auth.uid()) or member_b = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnline_threads from public, anon, authenticated;
grant select on horsegpt.barnline_threads to authenticated;

create table if not exists horsegpt.barnline_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null,
  sender_id uuid not null,
  body text not null check (char_length(body) between 1 and 4000),
  scrub_warned boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_barnline_messages_thread on horsegpt.barnline_messages (thread_id, created_at);
create index if not exists idx_barnline_messages_sender on horsegpt.barnline_messages (sender_id);
alter table horsegpt.barnline_messages enable row level security;
alter table horsegpt.barnline_messages force row level security;
drop policy if exists barnline_messages_party on horsegpt.barnline_messages;
create policy barnline_messages_party on horsegpt.barnline_messages
  for select to authenticated
  using (
    horsegpt.is_admin()
    or exists (
      select 1 from horsegpt.barnline_threads t
       where t.id = thread_id
         and (t.member_a = (select auth.uid()) or t.member_b = (select auth.uid()))
    )
  );
revoke all on horsegpt.barnline_messages from public, anon, authenticated;
grant select on horsegpt.barnline_messages to authenticated;

create or replace function horsegpt.barnline_open_thread(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_a uuid; v_b uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Pick another member' using errcode = '22023'; end if;
  if v_uid < p_other then v_a := v_uid; v_b := p_other; else v_a := p_other; v_b := v_uid; end if;
  insert into horsegpt.barnline_threads (member_a, member_b) values (v_a, v_b)
  on conflict (member_a, member_b) do nothing;
  select t.id into v_id from horsegpt.barnline_threads t where t.member_a = v_a and t.member_b = v_b;
  return v_id;
end $$;

create or replace function horsegpt.barnline_send(p_thread uuid, p_body text, p_warned boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (
    select 1 from horsegpt.barnline_threads t
     where t.id = p_thread and (t.member_a = v_uid or t.member_b = v_uid)
  ) then
    raise exception 'Thread closed' using errcode = '42501';
  end if;
  insert into horsegpt.barnline_messages (thread_id, sender_id, body, scrub_warned)
  values (p_thread, v_uid, btrim(p_body), coalesce(p_warned, false))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.barnline_open_thread(uuid) from public, anon;
revoke all on function horsegpt.barnline_send(uuid, text, boolean) from public, anon;
grant execute on function horsegpt.barnline_open_thread(uuid) to authenticated;
grant execute on function horsegpt.barnline_send(uuid, text, boolean) to authenticated;
