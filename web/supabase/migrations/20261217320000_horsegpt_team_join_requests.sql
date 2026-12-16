-- "Ask to be added" on farm and business pages (press walk Dec 16: the button said "isn't switched on yet").
-- A member asks to join a page's team with a role and a short note. The page owner and the page's admins see it
-- in Needs you and answer yes or no. Yes adds them to the team (org_members, active, the asked role). After 3 days
-- with no answer, HorseGPT staff (admins) can answer it too ("silence never hands a page over": staff decide).
-- Requests live in their own table so a request never counts as team membership anywhere.
-- Undo: web/supabase/undo/UNDO_20261217320000_horsegpt_team_join_requests.sql

create table if not exists horsegpt.team_join_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'staff', 'client', 'vet', 'viewer')),
  asked_as text check (asked_as is null or char_length(asked_as) <= 40),
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);
create unique index if not exists team_join_requests_one_open on horsegpt.team_join_requests (profile_id, user_id) where status = 'pending';
create index if not exists team_join_requests_profile_idx on horsegpt.team_join_requests (profile_id, status);
create index if not exists team_join_requests_user_idx on horsegpt.team_join_requests (user_id, created_at desc);
alter table horsegpt.team_join_requests enable row level security;
alter table horsegpt.team_join_requests force row level security;
-- Read: the asker, the page's owner and admins, staff. Writes only through the functions below.
drop policy if exists team_join_requests_select on horsegpt.team_join_requests;
create policy team_join_requests_select on horsegpt.team_join_requests for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_team_admin(profile_id) or horsegpt.is_admin());
revoke all on horsegpt.team_join_requests from anon;
grant select on horsegpt.team_join_requests to authenticated;

-- Ask. p_role is the team role ('admin' | 'staff' | 'client' | 'vet' | 'viewer'); p_asked_as is the screen's word
-- ("Manager", "Trainer") kept for the owners to read. Asking again while one is open updates it.
create or replace function horsegpt.team_request_join(p_profile uuid, p_role text, p_asked_as text default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); p horsegpt.profiles%rowtype; v_id uuid; v_name text; a record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select * into p from horsegpt.profiles where id = p_profile;
  if not found or p.hidden_at is not null or p.kind not in ('farm', 'business', 'trainer', 'producer', 'organization', 'event')
     or horsegpt.blocked_either(p.owner_id) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if p.owner_id = v_me or exists (select 1 from horsegpt.org_members m where m.profile_id = p_profile and m.user_id = v_me) then
    raise exception 'HG_ALREADY: you are already on this team' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.team_join_requests r where r.user_id = v_me and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_TOO_MANY: try again tomorrow' using errcode = '22023';
  end if;
  update horsegpt.team_join_requests r
     set role = p_role, asked_as = nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where r.profile_id = p_profile and r.user_id = v_me and r.status = 'pending'
  returning r.id into v_id;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.team_join_requests (profile_id, user_id, role, asked_as, note)
  values (p_profile, v_me, p_role, nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  returning id into v_id;
  v_name := horsegpt.display_name(v_me);
  for a in select p.owner_id as uid union select m.user_id from horsegpt.org_members m
            where m.profile_id = p_profile and m.status = 'active' and m.role = 'admin' loop
    perform horsegpt.notify(a.uid, 'account', 'team_request', v_name || ' asked to join ' || p.name,
                            nullif(left(btrim(coalesce(p_note, '')), 300), ''), '/needs-you', v_me, 'profile', p_profile);
  end loop;
  return v_id;
end $$;

-- Answer (page owner or page admin; staff once the request is 3 days old). Yes adds them to the team.
create or replace function horsegpt.team_answer_request(p_request uuid, p_accept boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.team_join_requests%rowtype; v_page text;
begin
  select * into r from horsegpt.team_join_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'HG_NOT_FOUND: that request is already answered' using errcode = '22023'; end if;
  if not (horsegpt.is_team_admin(r.profile_id) or (horsegpt.is_admin() and r.created_at < now() - interval '3 days')) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  select name into v_page from horsegpt.profiles where id = r.profile_id;
  if coalesce(p_accept, false) then
    insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
    values (r.profile_id, r.user_id, r.role, 'active', v_me)
    on conflict (profile_id, user_id) do update set role = excluded.role, status = 'active';
  end if;
  update horsegpt.team_join_requests set status = case when coalesce(p_accept, false) then 'accepted' else 'declined' end,
         decided_at = now(), decided_by = v_me where id = p_request;
  perform horsegpt.notify(r.user_id, 'account', 'team_request_answer',
    case when coalesce(p_accept, false) then 'You were added to ' || coalesce(v_page, 'a page') || '''s team'
         else 'Your request to join ' || coalesce(v_page, 'a page') || ' was not accepted' end,
    null, null, v_me, 'profile', r.profile_id);
end $$;

-- Take back my own open request.
create or replace function horsegpt.team_cancel_request(p_profile uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.team_join_requests set status = 'cancelled', decided_at = now(), decided_by = (select auth.uid())
  where profile_id = p_profile and user_id = (select auth.uid()) and status = 'pending' and horsegpt.is_member();
$$;

-- Open requests I can answer: on pages I own or admin, plus (for staff) any older than 3 days.
create or replace function horsegpt.team_requests_to_answer()
returns table (id uuid, profile_id uuid, page_name text, page_slug text, user_id uuid, member_name text, role text,
               asked_as text, note text, created_at timestamptz, overdue boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.profile_id, p.name, p.slug, r.user_id, horsegpt.display_name(r.user_id), r.role, r.asked_as, r.note, r.created_at,
         r.created_at < now() - interval '3 days'
  from horsegpt.team_join_requests r join horsegpt.profiles p on p.id = r.profile_id
  where horsegpt.is_member() and r.status = 'pending'
    and (horsegpt.is_team_admin(r.profile_id) or (horsegpt.is_admin() and r.created_at < now() - interval '3 days'))
  order by r.created_at desc
  limit 200;
$$;

-- My own open request on one page (the screen says "Request sent" instead of the form).
create or replace function horsegpt.team_my_request(p_profile uuid)
returns table (id uuid, role text, asked_as text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.role, r.asked_as, r.created_at from horsegpt.team_join_requests r
  where r.profile_id = p_profile and r.user_id = (select auth.uid()) and r.status = 'pending';
$$;

revoke all on function horsegpt.team_request_join(uuid, text, text, text), horsegpt.team_answer_request(uuid, boolean),
  horsegpt.team_cancel_request(uuid), horsegpt.team_requests_to_answer(), horsegpt.team_my_request(uuid) from public, anon;
grant execute on function horsegpt.team_request_join(uuid, text, text, text), horsegpt.team_answer_request(uuid, boolean),
  horsegpt.team_cancel_request(uuid), horsegpt.team_requests_to_answer(), horsegpt.team_my_request(uuid) to authenticated;
