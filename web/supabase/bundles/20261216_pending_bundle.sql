-- HorseGPT APP pending changes, ONE bundle (built 2026-12-16T04:33:53Z). Run with: psql -1 -v ON_ERROR_STOP=1 -f this_file
-- Any error = whole bundle rolls back, nothing changes. Schemas horsegpt / horsegpt_lockbox / storage policies only. No fleet_ops, no mail.
set statement_timeout = '10min';
set lock_timeout = '15s';

-- ===== PART 1: screen_gaps remainder (p03: file lines 1167-end; p01+p02 already live) =====
-- A new thread lands in the other person's Requests unless they follow the sender or share a team.
create or replace function horsegpt.dm_member_request_state()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if v_me_link is not null and new.link_id <> v_me_link then
    v_other := horsegpt.user_of_link(new.link_id);
    if not (horsegpt.follows_member(v_other, (select auth.uid())) or horsegpt.share_team(v_other, (select auth.uid()))) then
      new.state := 'request';
      new.state_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger dm_members_request_state before insert on horsegpt_lockbox.dm_members
  for each row execute function horsegpt.dm_member_request_state();

-- Inbox ('main') or Requests ('requests'): last_from_me, and other_read_at = when the other person last read
-- the thread (read receipt).
create or replace function horsegpt.dm_inbox(p_box text default 'main')
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, preview text, unread int,
               last_from_me boolean, other_read_at timestamptz, state text)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         o.read_at, me.state
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
    and me.state = case when p_box = 'requests' then 'request' else 'accepted' end
  order by t.last_message_at desc limit 200;
$$;

create or replace function horsegpt.dm_requests()
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, preview text, unread int,
               last_from_me boolean, other_read_at timestamptz, state text)
language sql stable security definer set search_path = '' as $$
  select * from horsegpt.dm_inbox('requests');
$$;

create or replace function horsegpt.dm_answer_request(p_thread uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.dm_members set state = case when p_accept then 'accepted' else 'declined' end, state_at = now()
   where thread_id = p_thread and link_id = horsegpt_lockbox.my_link() and state = 'request';
  if not found then raise exception 'HG_NOT_FOUND: no message request with that id' using errcode = '22023'; end if;
  return case when p_accept then 'accepted' else 'declined' end;
end $$;

-- When the other person last read this thread (null if never or not your thread).
create or replace function horsegpt.dm_thread_seen(p_thread uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select m.last_read_at from horsegpt_lockbox.dm_members m
  where m.thread_id = p_thread and m.link_id <> horsegpt_lockbox.my_link()
    and exists (select 1 from horsegpt_lockbox.dm_members me where me.thread_id = p_thread and me.link_id = horsegpt_lockbox.my_link())
  limit 1;
$$;

alter table horsegpt.posts drop constraint if exists posts_audience_check;
alter table horsegpt.posts add constraint posts_audience_check check (audience in ('everyone', 'followers', 'team', 'only_me'));
alter table horsegpt.post_reactions drop constraint if exists post_reactions_kind_check;
alter table horsegpt.post_reactions add constraint post_reactions_kind_check
  check (kind in ('like', 'love', 'congrats', 'helpful', 'well_done'));
alter table horsegpt.post_tags drop constraint if exists post_tags_tag_kind_check;
alter table horsegpt.post_tags add constraint post_tags_tag_kind_check check (tag_kind in ('member', 'profile', 'animal', 'event'));

-- Same as before plus 'only_me' (the author only; admins still see everything for reports).
create or replace function horsegpt.post_visible(p_author uuid, p_audience text, p_team uuid, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_author = (select auth.uid())
      or (horsegpt.is_member() and (
            horsegpt.is_admin()
            or (p_hidden is null and horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)
                and case p_audience
                      when 'everyone' then true
                      when 'followers' then horsegpt.follows_member((select auth.uid()), p_author)
                      when 'only_me' then false
                      else horsegpt.is_team_member(p_team) end)));
$$;

drop policy if exists post_tags_insert on horsegpt.post_tags;
create policy post_tags_insert on horsegpt.post_tags for insert to authenticated
  with check (horsegpt.post_author(post_id) = (select auth.uid())
              and case tag_kind
                when 'member' then horsegpt.account_active(tag_id) and not horsegpt.blocked_either(tag_id)
                                   and (not horsegpt.is_minor_account(tag_id) or horsegpt.is_connected((select auth.uid()), tag_id))
                when 'profile' then exists (select 1 from horsegpt.profiles p where p.id = tag_id)
                when 'event' then horsegpt.can_view_event(tag_id)
                else exists (select 1 from horsegpt.animals an where an.id = tag_id) end);

-- ===========================================================================
-- 5. SUPPORT AND ADMIN
-- ===========================================================================
alter table horsegpt.support_tickets drop constraint if exists support_tickets_topic_check;
alter table horsegpt.support_tickets add constraint support_tickets_topic_check
  check (topic in ('plan', 'invite', 'horses', 'uploads', 'account', 'data', 'problem', 'safety', 'child_account', 'chat', 'other'));

create or replace function horsegpt.my_reports()
returns table (id uuid, target_kind text, target_id uuid, reason text, note text, status text, created_at timestamptz,
               resolved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.target_kind, r.target_id, r.reason, r.note, r.status, r.created_at, r.resolved_at
  from horsegpt.reports r
  where r.reporter = (select auth.uid()) and horsegpt.is_member()
  order by r.created_at desc limit 200;
$$;

create or replace function horsegpt.admin_set_ticket_status(p_ticket uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change tickets' using errcode = '42501'; end if;
  if p_status not in ('open', 'waiting', 'closed') then raise exception 'Unknown status' using errcode = '22023'; end if;
  update horsegpt.support_tickets t set status = p_status, closed_at = case when p_status = 'closed' then now() end
   where t.id = p_ticket;
  if not found then raise exception 'Ticket not found' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_note, '')), '') is not null then
    insert into horsegpt.support_messages (ticket_id, author_id, from_support, internal, body)
    values (p_ticket, (select auth.uid()), true, true, left(btrim(p_note), 8000));
  end if;
end $$;

drop function if exists horsegpt.admin_find_members(text);
create function horsegpt.admin_find_members(p_q text default null, p_status text default null, p_limit int default 50,
  p_offset int default 0)
returns table (user_id uuid, member_no bigint, first_name text, last_name text, email text, status text,
               plan_slug text, created_at timestamptz, invited_by uuid, invited_by_name text, invites_made int,
               reports_against int, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up members' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('active', 'frozen', 'banned') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  return query
    select a.user_id, a.member_no, a.first_name, a.last_name, u.email::text, a.status,
           (select po.plan_slug from horsegpt.billing_plan_of(a.user_id) po), a.created_at,
           a.invited_by, (select ia.first_name || ' ' || ia.last_name from horsegpt.accounts ia where ia.user_id = a.invited_by),
           (select count(*)::int from horsegpt.invite_links i where i.created_by = a.user_id),
           (select count(*)::int from horsegpt.reports r where r.target_owner = a.user_id),
           count(*) over ()
    from horsegpt.accounts a join auth.users u on u.id = a.user_id
    where (p_status is null or a.status = p_status)
      and (v_q is null
       or (v_q ~ '^#?[0-9]{1,18}$' and a.member_no = ltrim(v_q, '#')::bigint)
       or position(v_q in lower(coalesce(u.email, ''))) > 0
       or position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0)
    order by a.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- ===========================================================================
-- 6. SIGN-UP PAGE: masked email hint (signed out). Never the email itself.
-- ===========================================================================
create or replace function horsegpt.invite_email_hint(p_code text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_email text;
begin
  if not horsegpt_lockbox.rate_ok('invite_email_hint:ip', horsegpt_lockbox.client_ip(), 30, interval '10 minutes') then
    return null;
  end if;
  if horsegpt.invite_status(p_code) <> 'ok' then return null; end if;
  select c.email into v_email from horsegpt.invite_links i join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
   where i.code = p_code;
  if v_email is null or position('@' in v_email) < 2 then return null; end if;
  return left(v_email, 1) || '***@' || split_part(v_email, '@', 2);
end $$;

-- ===========================================================================
-- ROW-LEVEL SECURITY on the new tables (enabled and forced), policies and grants. anon gets nothing.
-- ===========================================================================
do $$ declare t text; begin
  foreach t in array array['trust_levels', 'data_fix_events', 'record_votes', 'record_reputation', 'event_claims',
    'ownership_changes', 'ownership_change_lines', 'animal_leases', 'animal_liens', 'animal_disputes', 'people_history'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from public, anon, authenticated', t);
    execute format('grant all on horsegpt.%I to service_role', t);
  end loop;
end $$;
alter table horsegpt_lockbox.tie_invites enable row level security;
alter table horsegpt_lockbox.tie_invites force row level security;
revoke all on horsegpt_lockbox.tie_invites from public, anon, authenticated;

create policy trust_levels_select on horsegpt.trust_levels for select to authenticated using (horsegpt.is_member());
grant select on horsegpt.trust_levels to authenticated;

-- timeline rows: whoever can see the claim (data_fixes' own rules apply inside the subquery)
create policy data_fix_events_select on horsegpt.data_fix_events for select to authenticated
  using (exists (select 1 from horsegpt.data_fixes f where f.id = fix_id));
grant select on horsegpt.data_fix_events to authenticated;

create policy record_votes_select on horsegpt.record_votes for select to authenticated
  using (voter = (select auth.uid()) or horsegpt.is_admin());
grant select on horsegpt.record_votes to authenticated;

create policy record_reputation_select on horsegpt.record_reputation for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy record_reputation_admin_update on horsegpt.record_reputation for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
grant select, update (appeal_banned_until) on horsegpt.record_reputation to authenticated;

create policy event_claims_select on horsegpt.event_claims for select to authenticated
  using (claimer = (select auth.uid()) or horsegpt.is_admin() or horsegpt.can_run_event(event_id));
grant select on horsegpt.event_claims to authenticated;

create policy ownership_changes_select on horsegpt.ownership_changes for select to authenticated
  using (created_by = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin()
         or exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = id and l.party_user_id = (select auth.uid())));
grant select on horsegpt.ownership_changes to authenticated;
create or replace function horsegpt.ownership_change_visible(p_change uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.ownership_changes c where c.id = p_change
                 and (c.created_by = (select auth.uid()) or horsegpt.can_manage_animal(c.animal_id) or horsegpt.is_admin()
                      or exists (select 1 from horsegpt.ownership_change_lines l
                                 where l.change_id = c.id and l.party_user_id = (select auth.uid()))));
$$;
create policy ownership_change_lines_select on horsegpt.ownership_change_lines for select to authenticated
  using (party_user_id = (select auth.uid()) or horsegpt.ownership_change_visible(change_id));
grant select on horsegpt.ownership_change_lines to authenticated;

create policy animal_leases_select on horsegpt.animal_leases for select to authenticated
  using (lessee_user_id = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
grant select on horsegpt.animal_leases to authenticated;

-- liens: the horse's owner and managers keep them (direct writes).
create policy animal_liens_select on horsegpt.animal_liens for select to authenticated
  using (horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
create policy animal_liens_insert on horsegpt.animal_liens for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.can_manage_animal(animal_id));
create policy animal_liens_update on horsegpt.animal_liens for update to authenticated
  using (horsegpt.can_manage_animal(animal_id)) with check (horsegpt.can_manage_animal(animal_id));
grant select, insert (animal_id, holder_name, amount_cents, filed_on, released_on, note),
  update (holder_name, amount_cents, filed_on, released_on, note) on horsegpt.animal_liens to authenticated;

create policy animal_disputes_select on horsegpt.animal_disputes for select to authenticated
  using (opened_by = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.has_animal_tie(animal_id)
         or horsegpt.is_admin());
grant select on horsegpt.animal_disputes to authenticated;

create policy people_history_select on horsegpt.people_history for select to authenticated
  using (actor = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
grant select on horsegpt.people_history to authenticated;

-- views: signed-in members only (their own read rules apply through security_invoker)
revoke all on horsegpt.sire_offspring_results_v, horsegpt.sire_stats_v from public, anon, authenticated;
grant select on horsegpt.sire_offspring_results_v, horsegpt.sire_stats_v to authenticated, service_role;

-- functions
revoke all on function
  horsegpt.upload_set_review(uuid, jsonb), horsegpt.can_add_animal_records(uuid, text),
  horsegpt.care_note_add(text, text, uuid, uuid, date, text), horsegpt.parentage_trust(),
  horsegpt.animal_ancestor_set(uuid, text, text, text, uuid, text, text),
  horsegpt.data_fix_animal(text, text), horsegpt.data_fix_event(text, text), horsegpt.guard_data_fix_claim(),
  horsegpt._record_rights(uuid), horsegpt.data_fixes_track(), horsegpt.record_vote(uuid, text, text),
  horsegpt.records_audit_queue(int), horsegpt.records_withdraw_claim(uuid), horsegpt.records_appeal_claim(uuid, text, text, uuid[]),
  horsegpt.records_producer_respond(uuid, text, text), horsegpt.records_claim_timeline(uuid), horsegpt.my_record_trust(),
  horsegpt.event_claim_submit(uuid, text, text, text), horsegpt.admin_decide_event_claim(uuid, boolean, text),
  horsegpt.animal_frozen(uuid), horsegpt.guard_people_freeze(), horsegpt.people_log(),
  horsegpt.tie_add_by_name(uuid, text, text, text, numeric, text), horsegpt.ties_claim_by_email(),
  horsegpt.page_access_request(uuid, text, text), horsegpt.people_make_primary(uuid), horsegpt.tie_set_can_add_records(uuid, boolean),
  horsegpt.ownership_change_propose(uuid, jsonb, text, date, text), horsegpt.ownership_change_answer(uuid, boolean),
  horsegpt.ownership_change_visible(uuid),
  horsegpt.lease_offer(uuid, uuid, text, text, date, date, text, text, text), horsegpt.lease_respond(uuid, boolean),
  horsegpt.lease_end(uuid, date), horsegpt.people_dispute_open(uuid, text), horsegpt.admin_dispute_settle(uuid, text),
  horsegpt.dm_member_request_state(), horsegpt.dm_inbox(text), horsegpt.dm_requests(), horsegpt.dm_answer_request(uuid, boolean),
  horsegpt.dm_thread_seen(uuid), horsegpt.my_reports(), horsegpt.admin_set_ticket_status(uuid, text, text),
  horsegpt.admin_find_members(text, text, int, int), horsegpt.invite_email_hint(text)
  from public, anon, authenticated;
grant execute on function
  horsegpt.upload_set_review(uuid, jsonb), horsegpt.can_add_animal_records(uuid, text),
  horsegpt.care_note_add(text, text, uuid, uuid, date, text),
  horsegpt.animal_ancestor_set(uuid, text, text, text, uuid, text, text),
  horsegpt.record_vote(uuid, text, text),
  horsegpt.records_audit_queue(int), horsegpt.records_withdraw_claim(uuid), horsegpt.records_appeal_claim(uuid, text, text, uuid[]),
  horsegpt.records_producer_respond(uuid, text, text), horsegpt.records_claim_timeline(uuid), horsegpt.my_record_trust(),
  horsegpt.event_claim_submit(uuid, text, text, text), horsegpt.admin_decide_event_claim(uuid, boolean, text),
  horsegpt.animal_frozen(uuid),
  horsegpt.tie_add_by_name(uuid, text, text, text, numeric, text), horsegpt.ties_claim_by_email(),
  horsegpt.page_access_request(uuid, text, text), horsegpt.people_make_primary(uuid), horsegpt.tie_set_can_add_records(uuid, boolean),
  horsegpt.ownership_change_propose(uuid, jsonb, text, date, text), horsegpt.ownership_change_answer(uuid, boolean),
  horsegpt.ownership_change_visible(uuid),
  horsegpt.lease_offer(uuid, uuid, text, text, date, date, text, text, text), horsegpt.lease_respond(uuid, boolean),
  horsegpt.lease_end(uuid, date), horsegpt.people_dispute_open(uuid, text), horsegpt.admin_dispute_settle(uuid, text),
  horsegpt.dm_inbox(text), horsegpt.dm_requests(), horsegpt.dm_answer_request(uuid, boolean),
  horsegpt.dm_thread_seen(uuid), horsegpt.my_reports(), horsegpt.admin_set_ticket_status(uuid, text, text),
  horsegpt.admin_find_members(text, text, int, int), horsegpt.invite_email_hint(text)
  to authenticated;
-- the one new signed-out function: a masked hint, rate limited
grant execute on function horsegpt.invite_email_hint(text) to anon;

-- ===== PART: 20261217010000_horsegpt_wave5_social.sql =====
-- HorseGPT wave 5: social screens on the live social backend (2026-12-17).
-- Adds only read helpers the screens need and the "Who has me" opt-out. No new tables.
-- Builds on 20261216140000_horsegpt_profiles_social.sql (posts, post_tags, post_comments, post_reactions, follows,
-- mutes, notifications, notification_prefs, contact_optouts, dm_* in the lockbox, private notes).
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   * One function lists posts for the feed ("Following" or "Everyone"), one post, or one member's posts, with the
--     author's shown name, tags, comment and reaction counts and why it is in your feed. It uses the same "who can
--     see a post" rule as the database (audience, blocks, hidden posts, frozen accounts) and leaves out people and
--     pages you muted. When an admin hid your own post, you see that it is hidden and which rule it broke.
--   * Comments with the writer's shown name; notifications with who did it; a conversation header (who it is with,
--     whether you follow each other, whether you can still write, and when they last read it).
--   * How you and another member are linked (follow, mute, block, can message, and the under-18 messaging rule).
--   * Followers and following lists (private follows and blocked members left out; riders under 18 only shown to
--     people they are connected to), your mute list with names.
--   * "Who has me" (SOC-12): which farms and businesses list you as a client, and one switch to opt out of all of
--     them. Opting out removes you from those client lists and stops new ones being added.
--
-- UNDO (run as the database owner)
--   drop trigger if exists org_members_contact_optout on horsegpt.org_members;
--   drop trigger if exists barn_members_contact_optout on horsegpt.barn_members;
--   drop function if exists horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
--     horsegpt.social_hidden_reason(text, uuid, uuid), horsegpt.social_posts(text, timestamptz, int, uuid, uuid),
--     horsegpt.social_comments(uuid, int), horsegpt.social_notifications(int), horsegpt.social_relation(uuid),
--     horsegpt.social_follow_list(uuid, text, int), horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid),
--     horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean), horsegpt.guard_contact_optout() cascade;

-- ---------------------------------------------------------------------------
-- small helpers (same rules as the profiles / animals read policies)
-- ---------------------------------------------------------------------------
create or replace function horsegpt.social_page_visible(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.profiles p
    where p.id = p_profile and horsegpt.is_member()
      and (p.owner_id = (select auth.uid())
           or (p.hidden_at is null and not horsegpt.blocked_either(p.owner_id) and horsegpt.account_active(p.owner_id)
               and (p.visibility = 'members' or (p.visibility = 'team' and horsegpt.is_team_member(p.id))))));
$$;

create or replace function horsegpt.social_animal_visible(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.animals an
    where an.id = p_animal and horsegpt.is_member()
      and (an.owner_id = (select auth.uid())
           or (an.visibility = 'members' and an.hidden_at is null and not horsegpt.blocked_either(an.owner_id))));
$$;

-- Why an admin hid a post or comment (the report reason), for its own author only. Null for anyone else.
create or replace function horsegpt.social_hidden_reason(p_kind text, p_id uuid, p_author uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_author = (select auth.uid()) then coalesce(
    (select r.reason from horsegpt.reports r
      where r.target_kind = p_kind and r.target_id = p_id and r.status = 'hidden'
      order by r.resolved_at desc nulls last limit 1),
    (select r.reason from horsegpt.reports r
      where r.target_kind = 'member' and r.target_id = p_author and r.status = 'hidden'
      order by r.resolved_at desc nulls last limit 1),
    'other') end;
$$;

-- ---------------------------------------------------------------------------
-- posts for the screens
--   p_scope: 'following' (like my_feed), 'everyone' (every post you may see), 'post' (one post, p_post),
--            'author' (posts by p_author, newest first)
-- ---------------------------------------------------------------------------
create or replace function horsegpt.social_posts(p_scope text, p_before timestamptz default null, p_limit int default 20,
  p_post uuid default null, p_author uuid default null)
returns table (id uuid, author uuid, author_name text, author_member_no bigint, mine boolean, body text, media text[],
               audience text, team_profile_id uuid, team_name text, share_kind text, share_ref uuid, share_snapshot jsonb,
               created_at timestamptz, comments int, reactions jsonb, my_reaction text, tags jsonb, reason text,
               hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select p.id, p.author, coalesce(horsegpt.display_name(p.author), 'Member'), horsegpt.member_no_of(p.author),
         p.author = me.id, p.body, p.media, p.audience, p.team_profile_id,
         (select tp.name from horsegpt.profiles tp where tp.id = p.team_profile_id and horsegpt.social_page_visible(tp.id)),
         p.share_kind, p.share_ref, p.share_snapshot, p.created_at,
         (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id
            and (c.author = me.id or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author)))),
         coalesce((select jsonb_object_agg(x.kind, x.n) from (
                     select r.kind, count(*)::int n from horsegpt.post_reactions r
                     where r.post_id = p.id and not horsegpt.blocked_by_me(r.user_id) group by r.kind) x), '{}'::jsonb),
         (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = me.id),
         coalesce((select jsonb_agg(t.tag order by t.ord) from (
            select 1 as ord, jsonb_build_object('kind', 'animal', 'id', an.id, 'name',
                     case when an.barn_name is not null and an.barn_name <> an.name then an.name || ' (' || an.barn_name || ')' else an.name end) as tag
              from horsegpt.post_tags pt join horsegpt.animals an on an.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'animal' and horsegpt.social_animal_visible(an.id)
            union all
            select 2, jsonb_build_object('kind', 'profile', 'id', pr.id, 'name', pr.name, 'slug', pr.slug)
              from horsegpt.post_tags pt join horsegpt.profiles pr on pr.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'profile' and horsegpt.social_page_visible(pr.id)
            union all
            select 3, jsonb_build_object('kind', 'member', 'id', pt.tag_id, 'name', horsegpt.display_name(pt.tag_id),
                                         'member_no', horsegpt.member_no_of(pt.tag_id))
              from horsegpt.post_tags pt
              where pt.post_id = p.id and pt.tag_kind = 'member' and horsegpt.account_active(pt.tag_id)
                and not horsegpt.blocked_either(pt.tag_id)
                and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))) t), '[]'::jsonb),
         case when p_scope <> 'following' or p.author = me.id then null
              when horsegpt.follows_member(me.id, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
              when p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id) then 'Your farm team'
              else (select 'You follow ' || pr.name from horsegpt.post_tags pt
                      join horsegpt.follows f on f.follower = me.id and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                      join horsegpt.profiles pr on pr.id = pt.tag_id
                    where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1) end,
         p.hidden_at is not null,
         case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end
  from horsegpt.posts p, me
  where horsegpt.is_member()
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and case p_scope
      when 'post' then p.id = p_post
      when 'author' then p.author = p_author and (p.hidden_at is null or p.author = me.id)
      when 'everyone' then (p.hidden_at is null or p.author = me.id)
      when 'following' then (p.hidden_at is null or p.author = me.id)
           and (p.author = me.id
                or exists (select 1 from horsegpt.follows f where f.follower = me.id
                           and f.target_kind = 'member' and f.target_id = p.author)
                or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                             on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                           where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
                or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
      else false end
    and (p_scope in ('post', 'author')
         or (not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = 'member' and m.target_id = p.author)
             and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                               on m.muter = me.id and m.target_kind = 'profile' and m.target_id = t.tag_id
                             where t.post_id = p.id and t.tag_kind = 'profile')))
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- Comments on a post you can see, oldest first, with the writer's shown name.
create or replace function horsegpt.social_comments(p_post uuid, p_limit int default 50)
returns table (id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamptz,
               mine boolean, hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.post_id, c.author, coalesce(horsegpt.display_name(c.author), 'Member'), horsegpt.member_no_of(c.author),
         c.body, c.created_at, c.author = (select auth.uid()), c.hidden_at is not null,
         case when c.hidden_at is not null then horsegpt.social_hidden_reason('comment', c.id, c.author) end
  from horsegpt.post_comments c
  where c.post_id = p_post and horsegpt.is_member() and horsegpt.can_see_post(p_post)
    and (c.author = (select auth.uid())
         or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author))
         or horsegpt.is_admin())
  order by c.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$$;

-- In-app notifications with who did it (blocked members' names left out).
create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body, n.link,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.member_no_of(n.actor) end,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- How the signed-in member and p_user are linked. can_message is dm_can_message's answer
-- ('ok', 'youth_rule', 'unavailable', 'self', 'signed_out'). A private follow of you is not shown.
create or replace function horsegpt.social_relation(p_user uuid)
returns table (i_follow boolean, follows_me boolean, muted boolean, blocked boolean, can_message text)
language sql stable security definer set search_path = '' as $$
  select horsegpt.follows_member((select auth.uid()), p_user),
         exists (select 1 from horsegpt.follows f where f.follower = p_user and f.target_kind = 'member'
                 and f.target_id = (select auth.uid()) and not f.is_private),
         exists (select 1 from horsegpt.mutes m where m.muter = (select auth.uid()) and m.target_kind = 'member' and m.target_id = p_user),
         horsegpt.blocked_by_me(p_user),
         horsegpt.dm_can_message(p_user)
  where horsegpt.is_member() and horsegpt.is_account(p_user);
$$;

-- Followers / following of a member. Private follows show only to the follower; riders under 18 show only to people
-- they are connected to; nothing when either side blocked the other.
create or replace function horsegpt.social_follow_list(p_user uuid, p_which text, p_limit int default 200)
returns table (kind text, id uuid, name text, member_no bigint, slug text, followed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select x.kind, x.id, x.name, x.member_no, x.slug, x.followed_at from (
    -- followers: members who follow p_user
    select 'member'::text as kind, f.follower as id, horsegpt.display_name(f.follower) as name,
           horsegpt.member_no_of(f.follower) as member_no, null::text as slug, f.created_at as followed_at
    from horsegpt.follows f, me
    where p_which = 'followers' and f.target_kind = 'member' and f.target_id = p_user
      and (not f.is_private or f.follower = me.id)
      and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
      and (f.follower = me.id or not horsegpt.is_minor_account(f.follower) or horsegpt.is_connected(me.id, f.follower))
    union all
    -- following: members
    select 'member', f.target_id, horsegpt.display_name(f.target_id), horsegpt.member_no_of(f.target_id), null, f.created_at
    from horsegpt.follows f, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'member'
      and (not f.is_private or p_user = me.id)
      and horsegpt.account_active(f.target_id) and not horsegpt.blocked_either(f.target_id)
      and (f.target_id = me.id or not horsegpt.is_minor_account(f.target_id) or horsegpt.is_connected(me.id, f.target_id))
    union all
    -- following: pages
    select 'profile', pr.id, pr.name, null, pr.slug, f.created_at
    from horsegpt.follows f join horsegpt.profiles pr on pr.id = f.target_id, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'profile'
      and (not f.is_private or p_user = me.id) and horsegpt.social_page_visible(pr.id) and not pr.is_minor
    union all
    -- following: horses
    select 'animal', an.id, an.name, null, null, f.created_at
    from horsegpt.follows f join horsegpt.animals an on an.id = f.target_id, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'animal'
      and (not f.is_private or p_user = me.id) and horsegpt.social_animal_visible(an.id)
  ) x, me
  where horsegpt.is_member() and horsegpt.account_active(p_user) and not horsegpt.blocked_either(p_user)
    and (p_user = me.id or not horsegpt.is_minor_account(p_user) or horsegpt.is_connected(me.id, p_user))
  order by x.followed_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

-- Your mutes with names, for the Safety screen.
create or replace function horsegpt.social_my_mutes()
returns table (target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case when m.target_kind = 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)) end,
         m.created_at
  from horsegpt.mutes m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit 500;
$$;

-- One conversation's header, for a member of the thread only.
create or replace function horsegpt.dm_thread_card(p_thread uuid)
returns table (thread_id uuid, other_id uuid, other_name text, other_member_no bigint, i_follow boolean, follows_me boolean,
               blocked boolean, can_message text, other_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, coalesce(horsegpt.display_name(o.uid), 'Member'), horsegpt.member_no_of(o.uid),
         horsegpt.follows_member((select auth.uid()), o.uid), horsegpt.follows_member(o.uid, (select auth.uid())),
         horsegpt.blocked_by_me(o.uid), horsegpt.dm_can_message(o.uid),
         case when not horsegpt.blocked_either(o.uid) then o.last_read_at end
  from horsegpt_lockbox.dm_threads t
  join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where t.id = p_thread and horsegpt.is_member();
$$;

-- ---------------------------------------------------------------------------
-- WHO HAS ME (SOC-12): farms and businesses that list the member, and opt out of all client lists.
-- ---------------------------------------------------------------------------
create or replace function horsegpt.who_has_me()
returns table (source text, page_id uuid, page_name text, page_slug text, role text, since timestamptz, opted_out boolean)
language sql stable security definer set search_path = '' as $$
  select x.source, x.page_id, p.name, p.slug, x.role, x.since,
         exists (select 1 from horsegpt.contact_optouts o where o.user_id = (select auth.uid()) and o.all_businesses)
  from (
    select 'team'::text as source, m.profile_id as page_id, m.role, m.created_at as since
      from horsegpt.org_members m where m.user_id = (select auth.uid())
    union all
    select 'barn', b.barn_id, b.role, b.invited_at
      from horsegpt.barn_members b where b.user_id = (select auth.uid()) and b.removed_at is null
  ) x join horsegpt.profiles p on p.id = x.page_id
  where horsegpt.is_member()
  order by x.since desc limit 500;
$$;

-- Opt out of (true) or back into (false) being listed as a client by any business. Opting out takes the member off
-- every client list now; staff, vet and manager places stay (those are jobs, not contact lists). Returns rows removed.
create or replace function horsegpt.contact_optout_set(p_on boolean)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n int := 0; v_k int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(p_on, false) then
    insert into horsegpt.contact_optouts (user_id, all_businesses) values (v_me, true)
    on conflict (user_id) do update set all_businesses = true, opted_out_at = now();
    delete from horsegpt.org_members m where m.user_id = v_me and m.role = 'client';
    get diagnostics v_k = row_count; v_n := v_n + v_k;
    update horsegpt.barn_members b set removed_at = now() where b.user_id = v_me and b.role = 'client' and b.removed_at is null;
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  else
    delete from horsegpt.contact_optouts o where o.user_id = v_me;
  end if;
  return v_n;
end $$;

-- New client listings are refused for members who opted out.
create or replace function horsegpt.guard_contact_optout()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_new_listing boolean;
begin
  if new.role <> 'client'
     or not exists (select 1 from horsegpt.contact_optouts o where o.user_id = new.user_id and o.all_businesses) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_new_listing := true;
  else
    v_new_listing := old.role is distinct from new.role
      or ((to_jsonb(old) ->> 'removed_at') is not null and (to_jsonb(new) ->> 'removed_at') is null);
  end if;
  if v_new_listing then
    raise exception 'HG_CONTACT_OPTOUT: this member has opted out of business contact lists' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_members_contact_optout on horsegpt.org_members;
create trigger org_members_contact_optout before insert or update on horsegpt.org_members
  for each row execute function horsegpt.guard_contact_optout();
drop trigger if exists barn_members_contact_optout on horsegpt.barn_members;
create trigger barn_members_contact_optout before insert or update on horsegpt.barn_members
  for each row execute function horsegpt.guard_contact_optout();

-- ---------------------------------------------------------------------------
-- GRANTS
-- ---------------------------------------------------------------------------
revoke all on function horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
  horsegpt.social_hidden_reason(text, uuid, uuid), horsegpt.social_posts(text, timestamptz, int, uuid, uuid),
  horsegpt.social_comments(uuid, int), horsegpt.social_notifications(int), horsegpt.social_relation(uuid),
  horsegpt.social_follow_list(uuid, text, int), horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid),
  horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean), horsegpt.guard_contact_optout()
  from public, anon;
grant execute on function horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
  horsegpt.social_posts(text, timestamptz, int, uuid, uuid), horsegpt.social_comments(uuid, int),
  horsegpt.social_notifications(int), horsegpt.social_relation(uuid), horsegpt.social_follow_list(uuid, text, int),
  horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid), horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- SAFETY EPILOGUE: this file creates no tables. Re-assert the rules on the tables the screens touch.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['posts', 'post_tags', 'post_comments', 'post_reactions', 'follows', 'mutes', 'notifications',
                           'notification_prefs', 'contact_optouts', 'blocks', 'reports'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from anon', t);
  end loop;
end $$;

-- ===== PART: 20261217020000_horsegpt_wave5_groups.sql =====
-- HorseGPT: Wave 5 groups, barn announcements, meet horse people, fan judging and fantasy (2026-12-17).
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox only. Nothing here touches
-- fleet_ops, mail or public. No money moves through anything in this file.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   Groups, clubs and teams (feature map #55, #53, #56, #283)
--     * Any adult member can start a club, team, riding group, horse ownership group, rescue or therapy program
--       page. It has its own page, members, join requests, posts and a group chat.
--     * Joining: "open" groups let members join in one tap, "ask" groups need an admin to say yes, "invite only"
--       groups need an invite. Riders under 18 can join groups. Being in the same group does NOT let an adult
--       message a child privately: the normal under-18 message rule still applies.
--     * Group chat messages are kept in the private lockbox (like direct messages). Only group members read them.
--     * Ownership groups: the owners of one horse share updates. The owner can invite every co-owner on file
--       (from the horse's people list or horse shares) in one tap.
--     * Rescues and therapy programs (and any group) can show a link to their OWN donation page. HorseGPT takes no
--       money: it is a plain https link only.
--     * Every group, member, post and chat message can be reported; blocking a member hides them everywhere.
--   Barn announcements (#54)
--     * A barn owner or manager sends one announcement to everyone on the barn, to clients only, or to staff only.
--       Each person gets an in-app notice. People who are not on the barn never see it.
--   Ride sharing and stats (#58)
--     * Share one ride from your training log to the feed or to a group as a card; see rides, minutes and distance
--       for the month.
--   Meet horse people (#59, #291)
--     * Off by default. Only members who are 18 or older (checked in the database) can switch it on. Members under
--       18 never see it and can never be shown. A card shows only to people who also switched it on.
--       Messaging opens only after both people tap "Interested". Every card can be reported or blocked.
--   Fan judging and fantasy (#57, #285) - points only, no money, no prizes
--     * Fan judging: a member scores a run along with the judges, then sees the official score when it's posted.
--     * Fantasy: pick up to 5 horse-and-rider pairs for an event before it starts; points come from real results;
--       a leaderboard per event. Under-18 players show as initials.
--   Reports: report_item now also takes group, group_post, group_message and meet_profile (redefined from its
--   last definition in 20261216140000_horsegpt_profiles_social.sql), and admins can hide them.
--
-- UNDO (run as the database owner)
--   drop table if exists horsegpt_lockbox.group_messages, horsegpt.group_posts, horsegpt.group_members,
--     horsegpt.groups, horsegpt.barn_announcements, horsegpt.meet_choices, horsegpt.meet_profiles,
--     horsegpt.fan_scores, horsegpt.fantasy_picks cascade;
--   -- then drop every function listed in v_mine in the grants section at the end, and re-run from
--   -- 20261216140000_horsegpt_profiles_social.sql the bodies of report_item, admin_reports, admin_resolve_report
--   -- and the reports_target_kind_check constraint.

-- ===========================================================================
-- 0. SHARED HELPERS
-- ===========================================================================

-- Name to show for another member inside groups, boards and cards. Under-18 members show as initials unless the
-- signed-in member is connected to them (Kinnon: children's names are never shown publicly).
create or replace function horsegpt.safe_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
           when a.user_id = (select auth.uid()) then horsegpt.display_name(a.user_id)
           when a.adult_on > current_date and not horsegpt.is_connected((select auth.uid()), a.user_id)
             then 'Young rider ' || horsegpt.initials(a.first_name, a.last_name)
           else horsegpt.display_name(a.user_id) end
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$$;

-- 18 or older, checked in the database: signed up as 18+ (or has turned 18 since) and not under 18 today.
create or replace function horsegpt.is_adult_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user and a.status = 'active'
                   and (a.adult_on is null or a.adult_on <= current_date)
                   and (a.is_18_plus is true or (a.adult_on is not null and a.adult_on <= current_date)));
$$;

-- ===========================================================================
-- 1. GROUPS, CLUBS, TEAMS, OWNERSHIP GROUPS
-- ===========================================================================
create table horsegpt.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  kind text not null default 'club'
    check (kind in ('club', 'team', 'riding_group', 'ownership', 'rescue', 'therapy', 'other')),
  about text check (about is null or char_length(about) <= 2000),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  join_rule text not null default 'ask' check (join_rule in ('open', 'ask', 'invite')),
  visibility text not null default 'members' check (visibility in ('members', 'hidden')),
  -- the group's OWN donation page; HorseGPT never takes money (link only, https only)
  donate_url text check (donate_url is null or (donate_url ~ '^https://[^\s<>"]+$' and char_length(donate_url) <= 300)),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint groups_ownership_horse check (kind <> 'ownership' or animal_id is not null)
);
create index groups_owner_idx on horsegpt.groups (owner_id);
create index groups_animal_idx on horsegpt.groups (animal_id);
create index groups_hidden_by_idx on horsegpt.groups (hidden_by);
create index groups_name_idx on horsegpt.groups (lower(name) text_pattern_ops);
create index groups_state_idx on horsegpt.groups (state);
create trigger groups_touch before update on horsegpt.groups for each row execute function horsegpt.touch_updated_at();

-- Members. The owner has a row with role 'owner'. status: active, requested (asked to join), invited.
create table horsegpt.group_members (
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'requested', 'invited')),
  invited_by uuid references auth.users (id) on delete set null,
  request_note text check (request_note is null or char_length(request_note) <= 300),
  chat_read_at timestamptz,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (group_id, user_id)
);
create index group_members_user_idx on horsegpt.group_members (user_id, status);
create index group_members_invited_by_idx on horsegpt.group_members (invited_by);

create table horsegpt.group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text check (body is null or char_length(body) <= 3000),
  share_kind text check (share_kind is null or share_kind in ('ride', 'ride_stats')),
  share_snapshot jsonb check (share_snapshot is null or (jsonb_typeof(share_snapshot) = 'object' and pg_column_size(share_snapshot) <= 4000)),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint group_posts_not_empty check (coalesce(char_length(btrim(body)), 0) > 0 or share_kind is not null),
  constraint group_posts_share_pair check ((share_kind is null) = (share_snapshot is null))
);
create index group_posts_group_idx on horsegpt.group_posts (group_id, created_at desc);
create index group_posts_author_idx on horsegpt.group_posts (author, created_at desc);
create index group_posts_hidden_by_idx on horsegpt.group_posts (hidden_by);

-- Group chat message bodies sit in the private lockbox, like direct messages.
create table horsegpt_lockbox.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index group_messages_group_idx on horsegpt_lockbox.group_messages (group_id, created_at desc);
create index group_messages_sender_idx on horsegpt_lockbox.group_messages (sender_link, created_at desc);
create index group_messages_hidden_by_idx on horsegpt_lockbox.group_messages (hidden_by);

alter table horsegpt.groups enable row level security;
alter table horsegpt.groups force row level security;
alter table horsegpt.group_members enable row level security;
alter table horsegpt.group_members force row level security;
alter table horsegpt.group_posts enable row level security;
alter table horsegpt.group_posts force row level security;
alter table horsegpt_lockbox.group_messages enable row level security;
alter table horsegpt_lockbox.group_messages force row level security;

-- helpers (security definer so the read rules don't recurse)
create or replace function horsegpt.group_role(p_group uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from horsegpt.group_members m
  where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member();
$$;

create or replace function horsegpt.in_group(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.group_role(p_group) is not null;
$$;

create or replace function horsegpt.group_admin(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.group_role(p_group) in ('owner', 'admin'), false);
$$;

-- Can the signed-in member see the group's page (name, about, member count, donation link)?
create or replace function horsegpt.group_visible(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.groups g
    where g.id = p_group
      and (horsegpt.is_admin()
           or g.owner_id = (select auth.uid())
           or (g.hidden_at is null and horsegpt.account_active(g.owner_id) and not horsegpt.blocked_either(g.owner_id)
               and (g.visibility = 'members' or horsegpt.in_group(g.id)
                    or exists (select 1 from horsegpt.group_members m where m.group_id = g.id
                               and m.user_id = (select auth.uid()) and m.status = 'invited')))));
$$;

create policy groups_select on horsegpt.groups for select to authenticated using (horsegpt.group_visible(id));
-- Writes go through group_create / group_update (checks, slug, owner row). Owner may delete.
create policy groups_delete on horsegpt.groups for delete to authenticated using (owner_id = (select auth.uid()));

-- Members see the active member list of their groups; you always see your own rows; admins see everything.
create policy group_members_select on horsegpt.group_members for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin()
         or (horsegpt.in_group(group_id) and status = 'active' and not horsegpt.blocked_either(user_id))
         or horsegpt.group_admin(group_id));

create policy group_posts_select on horsegpt.group_posts for select to authenticated
  using (author = (select auth.uid()) or horsegpt.is_admin()
         or (hidden_at is null and horsegpt.in_group(group_id) and horsegpt.account_active(author)
             and not horsegpt.blocked_either(author)));
create policy group_posts_delete on horsegpt.group_posts for delete to authenticated
  using (author = (select auth.uid()) or horsegpt.group_admin(group_id));

-- group_messages: no policies, no grants. Reached only through group_chat_* functions.

-- Make a slug from a name, unique among groups.
create or replace function horsegpt.group_slug_for(p_name text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_base text; v_slug text; i int := 0;
begin
  v_base := trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'group'), 48);
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 3 then v_base := v_base || '-group'; end if;
  v_slug := v_base;
  while exists (select 1 from horsegpt.groups g where g.slug = v_slug) loop
    i := i + 1;
    v_slug := v_base || '-' || i;
  end loop;
  return v_slug;
end $$;

-- Start a group. Adults only (a group runner moderates its posts and chat). 5 new groups a day.
create or replace function horsegpt.group_create(p_name text, p_kind text, p_about text default null,
  p_join_rule text default 'ask', p_visibility text default 'members', p_city text default null,
  p_state text default null, p_donate_url text default null, p_animal uuid default null)
returns table (id uuid, slug text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_slug text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: an adult starts a group; ask a parent, coach or trainer to start it and add you' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.groups g
       where g.owner_id = v_me and g.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_RATE_LIMIT: 5 new groups a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_kind = 'ownership' then
    if p_animal is null then raise exception 'HG_PICK_HORSE: pick the horse this group is for' using errcode = '22023'; end if;
    if not (exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me)
            or exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_animal and t.party_user_id = v_me
                       and t.role in ('owner', 'co_owner') and t.status = 'active')) then
      raise exception 'HG_NOT_OWNER: only an owner of this horse can start its ownership group' using errcode = '42501';
    end if;
  elsif p_animal is not null then
    raise exception 'HG_BAD_KIND: only ownership groups are tied to a horse' using errcode = '22023';
  end if;
  v_slug := horsegpt.group_slug_for(p_name);
  insert into horsegpt.groups (owner_id, slug, name, kind, about, city, state, join_rule, visibility, donate_url, animal_id)
  values (v_me, v_slug, btrim(p_name), coalesce(p_kind, 'club'), nullif(btrim(coalesce(p_about, '')), ''),
          nullif(btrim(coalesce(p_city, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''),
          coalesce(p_join_rule, 'ask'), coalesce(p_visibility, 'members'), nullif(btrim(coalesce(p_donate_url, '')), ''), p_animal)
  returning groups.id into v_id;
  insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (v_id, v_me, 'owner', 'active', now());
  return query select v_id, v_slug;
end $$;

-- Group admins change the page (not the owner, slug, horse or hidden state).
create or replace function horsegpt.group_update(p_group uuid, p_name text, p_about text, p_join_rule text,
  p_visibility text, p_city text, p_state text, p_donate_url text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  update horsegpt.groups set name = btrim(p_name), about = nullif(btrim(coalesce(p_about, '')), ''),
         join_rule = coalesce(p_join_rule, join_rule), visibility = coalesce(p_visibility, visibility),
         city = nullif(btrim(coalesce(p_city, '')), ''), state = nullif(upper(btrim(coalesce(p_state, ''))), ''),
         donate_url = nullif(btrim(coalesce(p_donate_url, '')), '')
   where id = p_group;
end $$;

-- One group's page, for the signed-in member (0 rows when they can't see it).
create or replace function horsegpt.group_page(p_slug text)
returns table (id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text,
               visibility text, donate_url text, animal_id uuid, animal_name text, owner_id uuid, member_count int,
               my_role text, my_status text, pending_requests int, created_at timestamptz, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind, g.about, g.city, g.state, g.join_rule, g.visibility, g.donate_url, g.animal_id,
         case when g.animal_id is not null and horsegpt.in_group(g.id) then (select a.name from horsegpt.animals a where a.id = g.animal_id) end,
         g.owner_id,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'
            and horsegpt.account_active(m.user_id)),
         (select m.role from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()) and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid())),
         case when horsegpt.group_admin(g.id) then
           (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'requested') else 0 end,
         g.created_at, g.hidden_at is not null
  from horsegpt.groups g
  where g.slug = p_slug and horsegpt.group_visible(g.id);
$$;

-- My groups (active, invited, asked), newest activity first.
create or replace function horsegpt.my_groups()
returns table (id uuid, slug text, name text, kind text, member_count int, my_role text, my_status text,
               last_activity timestamptz, unread int)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind,
         (select count(*)::int from horsegpt.group_members x where x.group_id = g.id and x.status = 'active'),
         m.role, m.status,
         greatest(g.created_at,
                  (select max(p.created_at) from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null),
                  (select max(gm.created_at) from horsegpt_lockbox.group_messages gm where gm.group_id = g.id and gm.hidden_at is null)),
         case when m.status = 'active' then
           (select count(*)::int from horsegpt_lockbox.group_messages gm
             where gm.group_id = g.id and gm.hidden_at is null and gm.sender_link <> horsegpt_lockbox.my_link()
               and gm.created_at > coalesce(m.chat_read_at, m.joined_at, '-infinity'::timestamptz)
               and not horsegpt.blocked_either(horsegpt.user_of_link(gm.sender_link))) else 0 end
  from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  order by (m.status = 'invited') desc, 8 desc nulls last
  limit 200;
$$;

-- Find groups: name / about contains the words, optional state and kind. Hidden groups never show.
create or replace function horsegpt.group_search(p_q text default null, p_state text default null, p_kind text default null,
  p_limit int default 30)
returns table (id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text,
               member_count int, my_status text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind, left(g.about, 200), g.city, g.state, g.join_rule,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
  from horsegpt.groups g
  where g.visibility = 'members' and g.hidden_at is null and horsegpt.group_visible(g.id)
    and (coalesce(btrim(p_q), '') = '' or g.name ilike '%' || btrim(p_q) || '%' or g.about ilike '%' || btrim(p_q) || '%')
    and (coalesce(p_state, '') = '' or g.state = upper(p_state))
    and (coalesce(p_kind, '') = '' or g.kind = p_kind)
  order by (select count(*) from horsegpt.group_members m where m.group_id = g.id and m.status = 'active') desc, g.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;

-- Join (open), ask to join (ask), or accept an invite. Returns 'active' or 'requested'.
create or replace function horsegpt.group_join(p_group uuid, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_status text; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.group_visible(p_group) then raise exception 'HG_NOT_FOUND: that group is not here' using errcode = '22023'; end if;
  select * into g from horsegpt.groups where id = p_group;
  select m.status into v_status from horsegpt.group_members m where m.group_id = p_group and m.user_id = v_me;
  if v_status = 'active' then return 'active'; end if;
  if v_status = 'invited' or g.join_rule = 'open' then
    insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (p_group, v_me, 'member', 'active', now())
    on conflict (group_id, user_id) do update set status = 'active', joined_at = now();
    return 'active';
  end if;
  if g.join_rule = 'invite' then
    raise exception 'HG_INVITE_ONLY: this group is invite only; ask someone in it to invite you' using errcode = '42501';
  end if;
  if v_status = 'requested' then return 'requested'; end if;
  if (select count(*) from horsegpt.group_members m where m.user_id = v_me and m.status = 'requested'
        and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 join requests a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, request_note)
  values (p_group, v_me, 'member', 'requested', nullif(left(btrim(coalesce(p_note, '')), 300), ''));
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.role in ('owner', 'admin') loop
    perform horsegpt.notify(r.user_id, 'invites', 'group_request', 'Someone asked to join ' || g.name, null,
      '/groups/' || g.slug || '?show=members', v_me, 'group', p_group);
  end loop;
  return 'requested';
end $$;

-- A group admin says yes or no to a join request.
create or replace function horsegpt.group_answer_request(p_group uuid, p_user uuid, p_accept boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = p_user and m.status = 'requested') then
    raise exception 'HG_NOT_FOUND: no request from that member' using errcode = '22023';
  end if;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  if p_accept then
    update horsegpt.group_members set status = 'active', joined_at = now() where group_id = p_group and user_id = p_user;
    perform horsegpt.notify(p_user, 'invites', 'group_joined', 'You''re in ' || v_name, null, '/groups/' || v_slug,
      (select auth.uid()), 'group', p_group);
  else
    delete from horsegpt.group_members where group_id = p_group and user_id = p_user;
  end if;
end $$;

-- Invite a member by member number. Under-18 members can be invited only by someone the youth rule lets message
-- them (they follow the inviter or share a farm/team).
create or replace function horsegpt.group_invite(p_group uuid, p_member_no bigint)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_user uuid; v_why text; v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(v_user);
  if v_why = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: this member is under 18; they can join by asking, or be invited by someone they follow' using errcode = '42501';
  elsif v_why <> 'ok' then
    raise exception 'HG_NOT_FOUND: you can''t invite this member' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.group_members m where m.invited_by = v_me and m.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 invites a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, v_user, 'member', 'invited', v_me)
  on conflict (group_id, user_id) do update set status = case when horsegpt.group_members.status = 'requested' then 'active'
                                                              else horsegpt.group_members.status end,
                                                joined_at = case when horsegpt.group_members.status = 'requested' then now()
                                                                 else horsegpt.group_members.joined_at end;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  perform horsegpt.notify(v_user, 'invites', 'group_invite', 'You''re invited to ' || v_name, null, '/groups/' || v_slug, v_me, 'group', p_group);
  return 'invited';
end $$;

-- Ownership group: invite every co-owner of the horse on file (animal_ties owner/co_owner, horse shares).
create or replace function horsegpt.group_invite_owners(p_group uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_n int := 0; r record;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select * into g from horsegpt.groups where id = p_group;
  if g.kind <> 'ownership' or g.animal_id is null then raise exception 'HG_BAD_KIND: ownership groups only' using errcode = '22023'; end if;
  for r in
    select distinct u from (
      select a.owner_id u from horsegpt.animals a where a.id = g.animal_id
      union select t.party_user_id from horsegpt.animal_ties t
        where t.animal_id = g.animal_id and t.role in ('owner', 'co_owner') and t.status = 'active' and t.party_user_id is not null
      union select s.user_id from horsegpt.horse_shares s
        where s.animal_id = g.animal_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())) x
    where u is not null and u <> v_me and horsegpt.account_active(u) and horsegpt.dm_can_message(u) = 'ok'
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = u)
  loop
    insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, r.u, 'member', 'invited', v_me);
    perform horsegpt.notify(r.u, 'invites', 'group_invite', 'You''re invited to ' || g.name, null, '/groups/' || g.slug, v_me, 'group', p_group);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Leave a group (the owner can't leave; they delete the group or hand it over later).
create or replace function horsegpt.group_leave(p_group uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt.group_role(p_group) = 'owner' then
    raise exception 'HG_OWNER_STAYS: the owner can''t leave; delete the group instead' using errcode = '22023';
  end if;
  delete from horsegpt.group_members where group_id = p_group and user_id = (select auth.uid());
end $$;

-- Group admins remove a member or make them an admin.
create or replace function horsegpt.group_set_member(p_group uuid, p_user uuid, p_action text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_role text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select m.role into v_role from horsegpt.group_members m where m.group_id = p_group and m.user_id = p_user;
  if v_role is null then raise exception 'HG_NOT_FOUND: not in this group' using errcode = '22023'; end if;
  if v_role = 'owner' then raise exception 'HG_OWNER_STAYS: the owner can''t be changed here' using errcode = '22023'; end if;
  if p_action = 'remove' then
    delete from horsegpt.group_members where group_id = p_group and user_id = p_user;
  elsif p_action in ('admin', 'member') then
    if horsegpt.group_role(p_group) <> 'owner' then raise exception 'HG_NOT_ALLOWED: only the owner changes admins' using errcode = '42501'; end if;
    if horsegpt.is_minor_account(p_user) and p_action = 'admin' then
      raise exception 'HG_ADULTS_ONLY: group admins are 18 or older' using errcode = '22023';
    end if;
    update horsegpt.group_members set role = p_action where group_id = p_group and user_id = p_user and status = 'active';
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;
end $$;

-- The member list (group members only). can_message says whether the normal message rules let you write to
-- them privately (the under-18 rule is not loosened by sharing a group).
create or replace function horsegpt.group_member_list(p_group uuid)
returns table (user_id uuid, display_name text, member_no bigint, role text, status text, request_note text,
               joined_at timestamptz, is_me boolean, can_message boolean, is_young boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, horsegpt.safe_name(m.user_id),
         case when not horsegpt.is_minor_account(m.user_id) or horsegpt.is_connected((select auth.uid()), m.user_id)
              then a.member_no end,
         m.role, m.status, case when horsegpt.group_admin(p_group) then m.request_note end, m.joined_at,
         m.user_id = (select auth.uid()),
         m.user_id <> (select auth.uid()) and horsegpt.dm_can_message(m.user_id) = 'ok',
         horsegpt.is_minor_account(m.user_id)
  from horsegpt.group_members m join horsegpt.accounts a on a.user_id = m.user_id
  where m.group_id = p_group and a.status = 'active'
    and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and (m.status = 'active' or horsegpt.group_admin(p_group))
    and not horsegpt.blocked_either(m.user_id)
  order by (m.status = 'requested') desc, case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.joined_at
  limit 1000;
$$;

-- ---- posts ----------------------------------------------------------------
create or replace function horsegpt.group_post_add(p_group uuid, p_body text, p_share_kind text default null,
  p_share jsonb default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; r record; g horsegpt.groups%rowtype;
begin
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to post' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.group_posts p
       where p.author = v_me and p.created_at > now() - interval '1 day') >= 30 then
    raise exception 'HG_RATE_LIMIT: 30 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_posts (group_id, author, body, share_kind, share_snapshot)
  values (p_group, v_me, nullif(left(btrim(coalesce(p_body, '')), 3000), ''), p_share_kind, p_share)
  returning id into v_id;
  select * into g from horsegpt.groups where id = p_group;
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.user_id <> v_me
             limit 500 loop
    perform horsegpt.notify(r.user_id, 'comments', 'group_post', 'New post in ' || g.name, null, '/groups/' || g.slug, v_me, 'group_post', v_id);
  end loop;
  return v_id;
end $$;

create or replace function horsegpt.group_post_list(p_group uuid, p_before timestamptz default null, p_limit int default 20)
returns table (id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb,
               created_at timestamptz, mine boolean, can_delete boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.author, horsegpt.safe_name(p.author), p.body, p.share_kind, p.share_snapshot, p.created_at,
         p.author = (select auth.uid()), p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id)
  from horsegpt.group_posts p
  where p.group_id = p_group and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

create or replace function horsegpt.group_post_delete(p_post uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt.group_posts p where p.id = p_post
    and (p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id));
$$;

-- ---- group chat (bodies in the lockbox) ---------------------------------------------
create or replace function horsegpt.group_chat_send(p_group uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_RATE_LIMIT: 200 group messages a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $$;

-- Newest first. Members only. Blocked senders and hidden messages left out (you still see your own).
create or replace function horsegpt.group_chat_messages(p_group uuid, p_before timestamptz default null, p_limit int default 50)
returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = horsegpt_lockbox.my_link(), d.body, d.created_at
  from horsegpt_lockbox.group_messages d
  where d.group_id = p_group and horsegpt.in_group(p_group)
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
    and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

create or replace function horsegpt.group_chat_mark_read(p_group uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.group_members set chat_read_at = now()
  where group_id = p_group and user_id = (select auth.uid()) and status = 'active';
$$;

create or replace function horsegpt.group_chat_delete(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt_lockbox.group_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$$;

-- ===========================================================================
-- 2. RIDE SHARING AND STATS (training_logs)
-- ===========================================================================
-- This month's (or any month's) rides, minutes and distance for the signed-in rider.
create or replace function horsegpt.ride_stats(p_month date default null)
returns table (month date, rides int, minutes int, distance_m numeric, horses int)
language sql stable security definer set search_path = '' as $$
  select date_trunc('month', coalesce(p_month, current_date))::date,
         count(*)::int, coalesce(sum(t.minutes), 0)::int, coalesce(sum(t.distance_m), 0),
         count(distinct t.animal_id)::int
  from horsegpt.training_logs t
  where t.rider_id = (select auth.uid()) and horsegpt.is_member() and t.kind <> 'rest'
    and t.on_date >= date_trunc('month', coalesce(p_month, current_date))::date
    and t.on_date < (date_trunc('month', coalesce(p_month, current_date)) + interval '1 month')::date;
$$;

-- My recent rides to pick from when sharing.
create or replace function horsegpt.my_recent_rides(p_limit int default 20)
returns table (id uuid, on_date date, kind text, minutes int, distance_m numeric, what text, horse_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.on_date, t.kind, t.minutes, t.distance_m, t.what, a.name
  from horsegpt.training_logs t left join horsegpt.animals a on a.id = t.animal_id
  where t.rider_id = (select auth.uid()) and horsegpt.is_member() and t.kind <> 'rest'
  order by t.on_date desc, t.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- The card for one ride (only what is safe to share: no notes, no route, no video).
create or replace function horsegpt.ride_card(p_log uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('kind', 'ride', 'log_id', t.id, 'on_date', t.on_date, 'ride_kind', t.kind,
           'minutes', t.minutes, 'distance_m', round(t.distance_m), 'what', left(t.what, 140),
           'horse_name', case when a.visibility = 'members' then a.name end))
  from horsegpt.training_logs t left join horsegpt.animals a on a.id = t.animal_id
  where t.id = p_log and t.rider_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Share a ride to a group (p_group) or to the feed (p_group null). Returns the new post id.
create or replace function horsegpt.ride_share(p_log uuid, p_group uuid default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_card jsonb := horsegpt.ride_card(p_log); v_text text; v_id uuid;
begin
  if v_card is null then raise exception 'HG_NOT_FOUND: pick one of your own rides' using errcode = '22023'; end if;
  if p_group is not null then
    return horsegpt.group_post_add(p_group, p_note, 'ride', v_card);
  end if;
  v_text := concat_ws(E'\n', nullif(left(btrim(coalesce(p_note, '')), 2000), ''),
    'Ride: ' || concat_ws(' · ', to_char((v_card ->> 'on_date')::date, 'Mon FMDD'), v_card ->> 'horse_name',
      (v_card ->> 'minutes') || ' min', case when (v_card ->> 'distance_m') is not null
        then round(((v_card ->> 'distance_m')::numeric / 1609.344), 1) || ' mi' end));
  insert into horsegpt.posts (author, body, audience) values ((select auth.uid()), v_text, 'followers') returning id into v_id;
  return v_id;
end $$;

-- Share this month's stats card to a group.
create or replace function horsegpt.ride_stats_share(p_group uuid, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare s record;
begin
  select * into s from horsegpt.ride_stats(null);
  return horsegpt.group_post_add(p_group, p_note, 'ride_stats',
    jsonb_build_object('kind', 'ride_stats', 'month', s.month, 'rides', s.rides, 'minutes', s.minutes,
                       'distance_m', round(s.distance_m), 'horses', s.horses));
end $$;

-- ===========================================================================
-- 3. BARN ANNOUNCEMENTS (owner or manager -> everyone / clients / staff on the barn)
-- ===========================================================================
create table horsegpt.barn_announcements (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  audience text not null check (audience in ('everyone', 'clients', 'staff')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  sent_count int not null default 0 check (sent_count >= 0),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index barn_announcements_barn_idx on horsegpt.barn_announcements (barn_id, created_at desc);
create index barn_announcements_sender_idx on horsegpt.barn_announcements (sender_id);
create index barn_announcements_hidden_by_idx on horsegpt.barn_announcements (hidden_by);
alter table horsegpt.barn_announcements enable row level security;
alter table horsegpt.barn_announcements force row level security;

-- Who is on a barn, by audience: barn care team (barn_members) and page team (org_members). Clients = client role.
create or replace function horsegpt._barn_people(p_barn uuid, p_audience text)
returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct x.u from (
    select p.owner_id u, 'owner' r from horsegpt.profiles p where p.id = p_barn and p.kind in ('farm', 'business')
    union all
    select m.user_id, m.role from horsegpt.barn_members m
      where m.barn_id = p_barn and m.accepted_at is not null and m.removed_at is null
    union all
    select o.user_id, o.role from horsegpt.org_members o where o.profile_id = p_barn and o.status = 'active') x
  where horsegpt._active(x.u)
    and (p_audience = 'everyone' or (p_audience = 'clients' and x.r = 'client')
         or (p_audience = 'staff' and x.r <> 'client'));
$$;

-- May the signed-in member send announcements for this barn? (owner, delegate, manager, page team admin)
create or replace function horsegpt.barn_can_announce(p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (horsegpt._barn_access((select auth.uid()), p_barn, 'manage')
                                   or horsegpt.is_team_admin(p_barn));
$$;

-- Is the signed-in member someone this announcement is for (or its sender / a barn manager)?
create or replace function horsegpt.barn_announcement_for_me(p_barn uuid, p_audience text, p_sender uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    p_sender = (select auth.uid()) or horsegpt.barn_can_announce(p_barn)
    or exists (select 1 from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id = (select auth.uid())));
$$;

create policy barn_announcements_select on horsegpt.barn_announcements for select to authenticated
  using (horsegpt.is_admin()
         or (hidden_at is null and horsegpt.barn_announcement_for_me(barn_id, audience, sender_id)
             and not horsegpt.blocked_either(sender_id)));
create policy barn_announcements_delete on horsegpt.barn_announcements for delete to authenticated
  using (sender_id = (select auth.uid()));

-- Barns I can send announcements for.
create or replace function horsegpt.my_announce_barns()
returns table (barn_id uuid, name text, slug text, clients int, staff int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug,
         (select count(*)::int from horsegpt._barn_people(p.id, 'clients')),
         (select count(*)::int from horsegpt._barn_people(p.id, 'staff') s where s.user_id <> (select auth.uid()))
  from horsegpt.profiles p
  where p.kind in ('farm', 'business') and horsegpt.barn_can_announce(p.id)
    and (p.owner_id = (select auth.uid())
         or exists (select 1 from horsegpt.barn_members m where m.barn_id = p.id and m.user_id = (select auth.uid()))
         or exists (select 1 from horsegpt.org_members o where o.profile_id = p.id and o.user_id = (select auth.uid())))
  order by p.name;
$$;

-- Send one announcement. Each person on the chosen audience gets an in-app notice. 20 a day per sender.
create or replace function horsegpt.barn_announce(p_barn uuid, p_audience text, p_title text, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_n int := 0; r record; v_slug text;
begin
  if not horsegpt.barn_can_announce(p_barn) then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager sends announcements' using errcode = '42501';
  end if;
  if p_audience is null or p_audience not in ('everyone', 'clients', 'staff') then
    raise exception 'HG_BAD_AUDIENCE: pick who it is for' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.barn_announcements a
       where a.sender_id = v_me and a.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 announcements a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.barn_announcements (barn_id, sender_id, audience, title, body)
  values (p_barn, v_me, p_audience, btrim(p_title), btrim(p_body)) returning id into v_id;
  select p.slug into v_slug from horsegpt.profiles p where p.id = p_barn;
  for r in select bp.user_id from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id <> v_me loop
    perform horsegpt.notify(r.user_id, 'messages', 'barn_announcement', left(btrim(p_title), 200), left(btrim(p_body), 300),
      '/barn-announcements?barn=' || p_barn, v_me, 'barn_announcement', v_id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.barn_announcements set sent_count = v_n where id = v_id;
  return v_id;
end $$;

-- Announcements I can read (sent to me, or sent by my barn), newest first.
create or replace function horsegpt.barn_announcements_list(p_barn uuid default null, p_limit int default 50)
returns table (id uuid, barn_id uuid, barn_name text, audience text, title text, body text, sender_id uuid, sender_name text,
               sent_count int, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.barn_id, p.name, b.audience, b.title, b.body, b.sender_id, horsegpt.safe_name(b.sender_id),
         case when horsegpt.barn_can_announce(b.barn_id) then b.sent_count end, b.created_at, b.sender_id = (select auth.uid())
  from horsegpt.barn_announcements b join horsegpt.profiles p on p.id = b.barn_id
  where (p_barn is null or b.barn_id = p_barn) and b.hidden_at is null
    and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id)
    and not horsegpt.blocked_either(b.sender_id)
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

-- ===========================================================================
-- 4. MEET HORSE PEOPLE (18+ only, off by default, mutual interest before messaging)
-- ===========================================================================
create table horsegpt.meet_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  about text check (about is null or char_length(about) <= 500),
  looking_for text[] not null default '{riding_buddy}'
    check (cardinality(looking_for) between 1 and 3 and looking_for <@ array['riding_buddy', 'friends', 'dating']::text[]),
  disciplines text check (disciplines is null or char_length(disciplines) <= 120),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  is_on boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index meet_profiles_on_idx on horsegpt.meet_profiles (state) where is_on and hidden_at is null;
create index meet_profiles_hidden_by_idx on horsegpt.meet_profiles (hidden_by);
create trigger meet_profiles_touch before update on horsegpt.meet_profiles for each row execute function horsegpt.touch_updated_at();

create table horsegpt.meet_choices (
  chooser uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  choice text not null check (choice in ('interested', 'pass')),
  created_at timestamptz not null default now(),
  primary key (chooser, target),
  constraint meet_choices_not_self check (chooser <> target)
);
create index meet_choices_target_idx on horsegpt.meet_choices (target, choice);
alter table horsegpt.meet_profiles enable row level security;
alter table horsegpt.meet_profiles force row level security;
alter table horsegpt.meet_choices enable row level security;
alter table horsegpt.meet_choices force row level security;

-- The 18+ rule lives here, in the database: no meet profile row can exist or switch on for someone under 18.
create or replace function horsegpt.guard_meet_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- (an admin hiding a card skips the age check, so a frozen account's card can still be hidden)
  if coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' and not horsegpt.is_adult_account(new.user_id) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (new.hidden_at is not null or new.hidden_by is not null) then
    raise exception 'That field cannot be set' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
     and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger meet_profiles_guard before insert or update on horsegpt.meet_profiles
  for each row execute function horsegpt.guard_meet_profile();

-- Is this member someone the signed-in member may see in Meet? Both adult, both switched on, not hidden, no block.
create or replace function horsegpt.meet_visible(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_adult_account((select auth.uid())) and horsegpt.is_adult_account(p_user)
     and exists (select 1 from horsegpt.meet_profiles me where me.user_id = (select auth.uid()) and me.is_on and me.hidden_at is null)
     and exists (select 1 from horsegpt.meet_profiles t where t.user_id = p_user and t.is_on and t.hidden_at is null)
     and not horsegpt.blocked_either(p_user);
$$;

-- Your own row always; other rows only when meet_visible (adults who both switched on). Admins read all.
create policy meet_profiles_select on horsegpt.meet_profiles for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin() or horsegpt.meet_visible(user_id));
create policy meet_profiles_insert on horsegpt.meet_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy meet_profiles_update on horsegpt.meet_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy meet_profiles_delete on horsegpt.meet_profiles for delete to authenticated
  using (user_id = (select auth.uid()));
-- choices: only your own (nobody can see who passed on them, or who is interested before a match)
create policy meet_choices_select on horsegpt.meet_choices for select to authenticated
  using (chooser = (select auth.uid()));
create policy meet_choices_delete on horsegpt.meet_choices for delete to authenticated
  using (chooser = (select auth.uid()));

-- What the Meet screen should show: 'not_allowed' (under 18 or age unknown: the page shows nothing),
-- 'off' (adult, not switched on) or 'on'.
create or replace function horsegpt.meet_status()
returns table (status text, about text, looking_for text[], disciplines text, state text)
language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_adult_account((select auth.uid())) then 'not_allowed'
              when mp.is_on and mp.hidden_at is null then 'on' else 'off' end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.about end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.looking_for end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.disciplines end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.state end
  from (select 1) one
  left join horsegpt.meet_profiles mp on mp.user_id = (select auth.uid())
  where horsegpt.is_member();
$$;

-- Switch on (with the card details) or off.
create or replace function horsegpt.meet_set(p_on boolean, p_about text default null, p_looking_for text[] default null,
  p_disciplines text default null, p_state text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  insert into horsegpt.meet_profiles (user_id, about, looking_for, disciplines, state, is_on)
  values (v_me, nullif(btrim(coalesce(p_about, '')), ''), coalesce(p_looking_for, '{riding_buddy}'),
          nullif(btrim(coalesce(p_disciplines, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''), coalesce(p_on, false))
  on conflict (user_id) do update set
    about = case when p_about is null then horsegpt.meet_profiles.about else excluded.about end,
    looking_for = case when p_looking_for is null then horsegpt.meet_profiles.looking_for else excluded.looking_for end,
    disciplines = case when p_disciplines is null then horsegpt.meet_profiles.disciplines else excluded.disciplines end,
    state = case when p_state is null then horsegpt.meet_profiles.state else excluded.state end,
    is_on = excluded.is_on;
  return case when coalesce(p_on, false) then 'on' else 'off' end;
end $$;

-- Cards to look at: adults who switched on, not chosen yet, not blocked. Same state first.
create or replace function horsegpt.meet_cards(p_limit int default 20)
returns table (user_id uuid, display_name text, about text, looking_for text[], disciplines text, state text,
               interested_in_me boolean)
language sql stable security definer set search_path = '' as $$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.disciplines, t.state, false
  from horsegpt.meet_profiles t
  where t.user_id <> (select auth.uid()) and horsegpt.meet_visible(t.user_id)
    and not exists (select 1 from horsegpt.meet_choices c where c.chooser = (select auth.uid()) and c.target = t.user_id)
  order by (t.state is not distinct from (select m.state from horsegpt.meet_profiles m where m.user_id = (select auth.uid()))) desc,
           t.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- Interested or pass. Returns 'match' when both are interested (both get a notice), else 'saved'.
create or replace function horsegpt.meet_choose(p_user uuid, p_choice text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if p_choice not in ('interested', 'pass') then raise exception 'Unknown choice' using errcode = '22023'; end if;
  if not horsegpt.meet_visible(p_user) or p_user = v_me then
    raise exception 'HG_NOT_FOUND: that card is not here' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.meet_choices c
       where c.chooser = v_me and c.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_RATE_LIMIT: 200 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.meet_choices (chooser, target, choice) values (v_me, p_user, p_choice)
  on conflict (chooser, target) do update set choice = excluded.choice, created_at = now();
  if p_choice = 'interested' and exists (select 1 from horsegpt.meet_choices c
       where c.chooser = p_user and c.target = v_me and c.choice = 'interested') then
    perform horsegpt.notify(p_user, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', v_me, 'member', v_me);
    perform horsegpt.notify(v_me, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', p_user, 'member', p_user);
    return 'match';
  end if;
  return 'saved';
end $$;

-- Both said interested (and both still on, adult, not blocked).
create or replace function horsegpt.meet_is_match(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.meet_visible(p_user)
     and exists (select 1 from horsegpt.meet_choices a where a.chooser = (select auth.uid()) and a.target = p_user and a.choice = 'interested')
     and exists (select 1 from horsegpt.meet_choices b where b.chooser = p_user and b.target = (select auth.uid()) and b.choice = 'interested');
$$;

create or replace function horsegpt.meet_matches()
returns table (user_id uuid, display_name text, about text, looking_for text[], state text, matched_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.state, greatest(a.created_at, b.created_at)
  from horsegpt.meet_choices a
  join horsegpt.meet_choices b on b.chooser = a.target and b.target = a.chooser and b.choice = 'interested'
  join horsegpt.meet_profiles t on t.user_id = a.target
  where a.chooser = (select auth.uid()) and a.choice = 'interested' and horsegpt.meet_visible(a.target)
  order by 6 desc limit 200;
$$;

-- Open a conversation with a match (only after both said interested). Returns the direct-message thread id.
create or replace function horsegpt.meet_message(p_user uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.meet_is_match(p_user) then
    raise exception 'HG_NOT_MATCHED: you can message once you both tap Interested' using errcode = '42501';
  end if;
  return horsegpt.dm_open(p_user);
end $$;

-- ===========================================================================
-- 5. FAN JUDGING AND FANTASY (points only; no money, no prizes)
-- ===========================================================================
-- Mirrors the results read rule (results_select) for use inside the functions below.
create or replace function horsegpt.result_visible(p_result uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.results r where r.id = p_result and (
      horsegpt.can_run_event(r.event_id)
      or (r.status in ('unofficial', 'official', 'corrected')
          and horsegpt.result_public_ok(r.id, r.event_id, r.class_id, r.data_source_id, r.rider_profile_id, r.rider_opt_in,
                                        r.rider_name, r.horse_name, r.animal_id, r.registry_horse_id))));
$$;

create table horsegpt.fan_scores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  result_id uuid not null references horsegpt.results (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  score numeric(6,2) not null check (score >= 0 and score <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, result_id)
);
create index fan_scores_result_idx on horsegpt.fan_scores (result_id);
create index fan_scores_class_idx on horsegpt.fan_scores (class_id);
create trigger fan_scores_touch before update on horsegpt.fan_scores for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.fan_scores enable row level security;
alter table horsegpt.fan_scores force row level security;
create policy fan_scores_select on horsegpt.fan_scores for select to authenticated using (user_id = (select auth.uid()));
create policy fan_scores_delete on horsegpt.fan_scores for delete to authenticated using (user_id = (select auth.uid()));

create table horsegpt.fantasy_picks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  pick_key text not null check (char_length(pick_key) between 1 and 250),
  created_at timestamptz not null default now(),
  unique (user_id, event_id, pick_key)
);
create index fantasy_picks_event_idx on horsegpt.fantasy_picks (event_id, user_id);
alter table horsegpt.fantasy_picks enable row level security;
alter table horsegpt.fantasy_picks force row level security;
create policy fantasy_picks_select on horsegpt.fantasy_picks for select to authenticated using (user_id = (select auth.uid()));
create policy fantasy_picks_delete on horsegpt.fantasy_picks for delete to authenticated
  using (user_id = (select auth.uid())
         and exists (select 1 from horsegpt.events e where e.id = event_id and e.starts_on > current_date
                     and e.status in ('published', 'draft')));

-- Same rule as lib/groups-core.ts fantasyPoints(): 1st = 10 points down to 10th = 1; placed lower = 1;
-- no place or no time = 0.
create or replace function horsegpt.fantasy_points(p_place int, p_no_time text)
returns int language sql immutable set search_path = '' as $$
  select case when p_no_time is not null or p_place is null or p_place < 1 then 0
              when p_place <= 10 then 11 - p_place else 1 end;
$$;

create or replace function horsegpt.pick_key(p_horse text, p_rider text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(p_horse, '')), '\s+', ' ', 'g')) || '|' ||
         lower(regexp_replace(btrim(coalesce(p_rider, '')), '\s+', ' ', 'g'));
$$;

-- Events for the fan screens: visible, not drafts, from 30 days back to 90 days ahead.
create or replace function horsegpt.fan_events(p_limit int default 40)
returns table (id uuid, name text, slug text, starts_on date, ends_on date, city text, state text, status text,
               picks_open boolean, my_picks int, results_in int)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.slug, e.starts_on, e.ends_on, e.city, e.state, e.status,
         e.starts_on > current_date and e.status = 'published',
         (select count(*)::int from horsegpt.fantasy_picks f where f.event_id = e.id and f.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected')
            and horsegpt.result_visible(r.id))
  from horsegpt.events e
  where e.status <> 'draft' and e.status <> 'cancelled' and horsegpt.can_view_event(e.id)
    and e.starts_on between current_date - 30 and current_date + 90
  order by abs(e.starts_on - current_date), e.starts_on
  limit greatest(1, least(coalesce(p_limit, 40), 100));
$$;

-- Horse-and-rider pairs to pick from: the event's entries in classes shown on HorseGPT (rider page privacy and
-- suppressions respected), plus any visible results.
create or replace function horsegpt.fantasy_field(p_event uuid)
returns table (horse_name text, rider_name text, pick_key text, classes text, picked boolean)
language sql stable security definer set search_path = '' as $$
  with pool as (
    select en.horse_name h, en.rider_name rd, c.name cn
    from horsegpt.entries en join horsegpt.classes c on c.id = en.class_id
    where en.event_id = p_event and en.status not in ('scratched', 'cancelled') and en.horse_name is not null
      and c.show_on_horsegpt and c.revoked_at is null and horsegpt.rider_visible(en.rider_profile_id)
      and not horsegpt.is_suppressed('horse_name', en.horse_name) and not horsegpt.is_suppressed('rider_name', en.rider_name)
      and not horsegpt.is_suppressed('rider_profile', en.rider_profile_id::text)
    union all
    select r.horse_name, r.rider_name, c.name
    from horsegpt.results r join horsegpt.classes c on c.id = r.class_id
    where r.event_id = p_event and r.horse_name is not null and horsegpt.result_visible(r.id)),
  grouped as (
    select min(p.h) h, min(p.rd) rd, horsegpt.pick_key(p.h, p.rd) k, string_agg(distinct p.cn, ', ') cls
    from pool p
    where horsegpt.can_view_event(p_event)
    group by horsegpt.pick_key(p.h, p.rd))
  select g.h, g.rd, g.k, g.cls,
         exists (select 1 from horsegpt.fantasy_picks f where f.event_id = p_event and f.user_id = (select auth.uid())
                 and f.pick_key = g.k)
  from grouped g
  order by g.h
  limit 500;
$$;

-- Pick (or un-pick) a pair. Up to 5 per event, only before the event starts.
create or replace function horsegpt.fantasy_pick(p_event uuid, p_horse text, p_rider text default null, p_remove boolean default false)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.events%rowtype; v_key text := horsegpt.pick_key(p_horse, p_rider); v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into e from horsegpt.events where id = p_event;
  if not found or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: that event is not here' using errcode = '22023'; end if;
  if e.starts_on <= current_date or e.status <> 'published' then
    raise exception 'HG_PICKS_CLOSED: picks close when the event starts' using errcode = '22023';
  end if;
  if p_remove then
    delete from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key;
  else
    if not exists (select 1 from horsegpt.fantasy_field(p_event) ff where ff.pick_key = v_key) then
      raise exception 'HG_NOT_IN_FIELD: pick a horse and rider entered in this event' using errcode = '22023';
    end if;
    if (select count(*) from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event) >= 5
       and not exists (select 1 from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key) then
      raise exception 'HG_PICKS_FULL: you can pick up to 5; take one off first' using errcode = '22023';
    end if;
    insert into horsegpt.fantasy_picks (user_id, event_id, horse_name, rider_name, pick_key)
    values (v_me, p_event, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), v_key)
    on conflict (user_id, event_id, pick_key) do nothing;
  end if;
  select count(*)::int into v_n from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event;
  return v_n;
end $$;

-- Points for one player's picks at one event (official/corrected visible results only).
create or replace function horsegpt._fantasy_total(p_user uuid, p_event uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(horsegpt.fantasy_points(r.place, r.no_time_code)), 0)::int
  from horsegpt.fantasy_picks f
  join horsegpt.results r on r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
  where f.user_id = p_user and f.event_id = p_event and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id);
$$;

-- My picks with points so far.
create or replace function horsegpt.fantasy_my_picks(p_event uuid)
returns table (horse_name text, rider_name text, pick_key text, points int, runs int)
language sql stable security definer set search_path = '' as $$
  select f.horse_name, f.rider_name, f.pick_key,
         coalesce((select sum(horsegpt.fantasy_points(r.place, r.no_time_code))::int from horsegpt.results r
                   where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
                     and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id)), 0),
         (select count(*)::int from horsegpt.results r
           where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
             and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id))
  from horsegpt.fantasy_picks f
  where f.user_id = (select auth.uid()) and f.event_id = p_event
  order by f.created_at;
$$;

-- Leaderboard for one event: rank, name (young players as initials), points. Blocked players left out.
create or replace function horsegpt.fantasy_leaderboard(p_event uuid, p_limit int default 100)
returns table (place int, display_name text, points int, picks int, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with players as (
    select f.user_id, count(*)::int n from horsegpt.fantasy_picks f
    where f.event_id = p_event and horsegpt.can_view_event(p_event) and horsegpt.account_active(f.user_id)
      and not horsegpt.blocked_either(f.user_id)
    group by f.user_id),
  scored as (select p.user_id, p.n, horsegpt._fantasy_total(p.user_id, p_event) pts from players p)
  select (rank() over (order by s.pts desc))::int, horsegpt.safe_name(s.user_id), s.pts, s.n, s.user_id = (select auth.uid())
  from scored s
  order by s.pts desc, s.user_id = (select auth.uid()) desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

-- Fan judging: classes with runs at one event.
create or replace function horsegpt.fan_classes(p_event uuid)
returns table (class_id uuid, name text, discipline text, runs int, scored_by_me int, official_posted int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.discipline,
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and horsegpt.result_visible(r.id)),
         (select count(*)::int from horsegpt.fan_scores s where s.class_id = c.id and s.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected')
            and r.score is not null and horsegpt.result_visible(r.id))
  from horsegpt.classes c
  where c.event_id = p_event and horsegpt.can_view_event(p_event) and c.show_on_horsegpt and c.revoked_at is null
  order by c.sort, c.name;
$$;

-- Score a run along with the judges (one score per run per member; change it until the official score posts).
create or replace function horsegpt.fan_score_set(p_result uuid, p_score numeric)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.results%rowtype;
begin
  if not horsegpt.result_visible(p_result) then raise exception 'HG_NOT_FOUND: that run is not here' using errcode = '22023'; end if;
  select * into r from horsegpt.results where id = p_result;
  if r.status in ('official', 'corrected') and r.score is not null
     and exists (select 1 from horsegpt.fan_scores s where s.user_id = v_me and s.result_id = p_result) then
    raise exception 'HG_LOCKED: the official score is posted; your score is locked' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000 then raise exception 'HG_BAD_SCORE: enter a score from 0 to 1000' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fan_scores s
       where s.user_id = v_me and s.updated_at > now() - interval '1 day') >= 500 then
    raise exception 'HG_RATE_LIMIT: 500 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.fan_scores (user_id, result_id, class_id, score) values (v_me, p_result, r.class_id, round(p_score, 2))
  on conflict (user_id, result_id) do update set score = excluded.score;
end $$;

-- The runs of one class with my score, the official score (once posted) and the fan average (3 or more fans).
create or replace function horsegpt.fan_class_board(p_class uuid)
returns table (result_id uuid, run_order int, horse_name text, rider_name text, my_score numeric, official_score numeric,
               official boolean, fan_avg numeric, fans int, place int)
language sql stable security definer set search_path = '' as $$
  select r.id, r.run_order, r.horse_name, r.rider_name,
         (select s.score from horsegpt.fan_scores s where s.result_id = r.id and s.user_id = (select auth.uid())),
         case when r.status in ('official', 'corrected') then r.score end,
         r.status in ('official', 'corrected') and r.score is not null,
         case when (select count(*) from horsegpt.fan_scores s where s.result_id = r.id) >= 3
              then (select round(avg(s.score), 2) from horsegpt.fan_scores s where s.result_id = r.id) end,
         (select count(*)::int from horsegpt.fan_scores s where s.result_id = r.id),
         case when r.status in ('official', 'corrected') then r.place end
  from horsegpt.results r
  where r.class_id = p_class and horsegpt.result_visible(r.id)
  order by r.run_order nulls last, r.place nulls last, r.horse_name
  limit 500;
$$;

-- ===========================================================================
-- 6. REPORTS: groups, group posts, group chat messages and meet cards too
--    (redefined from their LAST definition in 20261216140000_horsegpt_profiles_social.sql; same signatures)
-- ===========================================================================
alter table horsegpt.reports drop constraint if exists reports_target_kind_check;
alter table horsegpt.reports add constraint reports_target_kind_check
  check (target_kind in ('profile', 'animal', 'member', 'post', 'comment', 'message',
                         'group', 'group_post', 'group_message', 'meet_profile', 'barn_announcement'));

create or replace function horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_REPORT_LIMIT: 10 reports a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  if p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_id and p.visibility <> 'private';
  elsif p_kind = 'animal' then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_id and a.visibility = 'members';
  elsif p_kind = 'member' then
    select a.user_id into v_owner from horsegpt.accounts a where a.user_id = p_id;
  elsif p_kind = 'post' then
    select p.author into v_owner from horsegpt.posts p
    where p.id = p_id and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at);
  elsif p_kind = 'comment' then
    select c.author into v_owner from horsegpt.post_comments c where c.id = p_id and horsegpt.can_see_post(c.post_id);
  elsif p_kind = 'message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.dm_messages d
    where d.id = p_id and exists (select 1 from horsegpt_lockbox.dm_members m
                                  where m.thread_id = d.thread_id and m.link_id = horsegpt_lockbox.my_link());
  elsif p_kind = 'group' then
    select g.owner_id into v_owner from horsegpt.groups g where g.id = p_id and horsegpt.group_visible(g.id);
  elsif p_kind = 'group_post' then
    select p.author into v_owner from horsegpt.group_posts p where p.id = p_id and horsegpt.in_group(p.group_id);
  elsif p_kind = 'group_message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.group_messages d
    where d.id = p_id and horsegpt.in_group(d.group_id);
  elsif p_kind = 'meet_profile' then
    select mp.user_id into v_owner from horsegpt.meet_profiles mp where mp.user_id = p_id and horsegpt.meet_visible(mp.user_id);
  elsif p_kind = 'barn_announcement' then
    select b.sender_id into v_owner from horsegpt.barn_announcements b
    where b.id = p_id and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id);
  else
    raise exception 'HG_BAD_KIND: unknown thing to report' using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report yourself' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, note)
  values (v_me, p_kind, p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing
  returning id into v_report;
  -- urgent reasons alert every admin at once (pick for SOC-19)
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report',
        case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/reports', null, 'report', v_report);
    end loop;
  end if;
  return 'ok';
end $$;

create or replace function horsegpt.admin_reports(p_status text default 'open')
returns table (id uuid, target_kind text, target_id uuid, target_label text, target_href text, target_hidden boolean,
               reason text, note text, reporter_name text, owner_name text, status text, created_at timestamptz,
               resolved_at timestamptz, same_target_open int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.target_kind, r.target_id,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select left(coalesce(po.body, '[photo or share]'), 80) from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select left(pc.body, 80) from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select 'Message: ' || left(coalesce(d.body, '[attachment]'), 60) from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select 'Group: ' || g.name from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select 'Group post: ' || left(coalesce(gp.body, '[ride card]'), 60) from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select 'Group chat: ' || left(gm.body, 60) from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select 'Meet card: ' || left(coalesce(mp.about, '(no about text)'), 60) from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select 'Announcement: ' || ba.title from horsegpt.barn_announcements ba where ba.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             when 'post' then '/posts/' || r.target_id
             when 'comment' then (select '/posts/' || pc.post_id from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then '/admin/reports/' || r.id
             when 'group' then (select '/groups/' || g.slug from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select '/groups/' || g.slug from horsegpt.group_posts gp join horsegpt.groups g on g.id = gp.group_id where gp.id = r.target_id)
             when 'group_message' then '/admin/reports/' || r.id
             when 'meet_profile' then '/admin/reports/' || r.id
             when 'barn_announcement' then '/admin/reports/' || r.id
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select po.hidden_at is not null from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select pc.hidden_at is not null from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select d.hidden_at is not null from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select g.hidden_at is not null from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select gp.hidden_at is not null from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select gm.hidden_at is not null from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select mp.hidden_at is not null from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select ba.hidden_at is not null from horsegpt.barn_announcements ba where ba.id = r.target_id)
             else false end,
           r.reason, r.note,
           coalesce((select ra.first_name || ' ' || ra.last_name from horsegpt.accounts ra where ra.user_id = r.reporter), 'UNKNOWN'),
           coalesce((select oa.first_name || ' ' || oa.last_name from horsegpt.accounts oa where oa.user_id = r.target_owner), 'UNKNOWN'),
           r.status, r.created_at, r.resolved_at,
           (select count(*)::int from horsegpt.reports r2
             where r2.target_kind = r.target_kind and r2.target_id = r.target_id and r2.status = 'open')
    from horsegpt.reports r
    where r.status = coalesce(p_status, r.status)
    order by (r.status = 'open' and r.reason in ('minor', 'animal_welfare')) desc, r.created_at desc limit 500;
end $$;

create or replace function horsegpt.admin_resolve_report(p_report uuid, p_action text, p_note text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.reports%rowtype; v_n int;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('hide', 'no_action') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from horsegpt.reports where id = p_report for update;
  if not found or r.status <> 'open' then
    raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023';
  end if;
  if p_action = 'hide' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    if r.target_kind = 'profile' then
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'animal' then
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'post' then
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'comment' then
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'message' then
      update horsegpt_lockbox.dm_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group' then
      update horsegpt.groups set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_post' then
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_message' then
      update horsegpt_lockbox.group_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'meet_profile' then
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'barn_announcement' then
      update horsegpt.barn_announcements set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    end if;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  with closed as (
    update horsegpt.reports
       set status = case when p_action = 'hide' then 'hidden' else 'no_action' end, resolved_at = now(), resolved_by = v_me
     where target_kind = r.target_kind and target_id = r.target_id and status = 'open'
     returning id)
  insert into horsegpt.report_actions (report_id, action, note, acted_by)
  select c.id, p_action, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_me from closed c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Admin: read one reported group chat message, meet card or announcement (only ones that were reported).
create or replace function horsegpt.admin_reported_group_item(p_report uuid)
returns table (kind text, author uuid, author_name text, body text, created_at timestamptz, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported items' using errcode = '42501'; end if;
  return query
    select r.target_kind, coalesce(horsegpt.user_of_link(gm.sender_link), mp.user_id, ba.sender_id),
           horsegpt.display_name(coalesce(horsegpt.user_of_link(gm.sender_link), mp.user_id, ba.sender_id)),
           coalesce(gm.body, mp.about, ba.title || E'\n' || ba.body),
           coalesce(gm.created_at, mp.updated_at, ba.created_at),
           coalesce(gm.hidden_at, mp.hidden_at, ba.hidden_at) is not null
    from horsegpt.reports r
    left join horsegpt_lockbox.group_messages gm on r.target_kind = 'group_message' and gm.id = r.target_id
    left join horsegpt.meet_profiles mp on r.target_kind = 'meet_profile' and mp.user_id = r.target_id
    left join horsegpt.barn_announcements ba on r.target_kind = 'barn_announcement' and ba.id = r.target_id
    where r.id = p_report and r.target_kind in ('group_message', 'meet_profile', 'barn_announcement');
end $$;

-- Hiding is admin-only on the new tables too (hidden_at / hidden_by can't be set by members).
create or replace function horsegpt.guard_wave5_hidden()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger groups_guard before insert or update on horsegpt.groups
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger group_posts_guard before insert or update on horsegpt.group_posts
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger group_messages_guard before insert or update on horsegpt_lockbox.group_messages
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger barn_announcements_guard before insert or update on horsegpt.barn_announcements
  for each row execute function horsegpt.guard_wave5_hidden();

-- ===========================================================================
-- 7. GRANTS (row-level security still decides rows). anon gets nothing.
-- ===========================================================================
grant select, delete on horsegpt.groups to authenticated;
grant select on horsegpt.group_members to authenticated;
grant select, delete on horsegpt.group_posts to authenticated;
grant select, delete on horsegpt.barn_announcements to authenticated;
grant select, insert (about, looking_for, disciplines, state, is_on), update (about, looking_for, disciplines, state, is_on),
  delete on horsegpt.meet_profiles to authenticated;
grant select, delete on horsegpt.meet_choices to authenticated;
grant select, delete on horsegpt.fan_scores to authenticated;
grant select, delete on horsegpt.fantasy_picks to authenticated;
grant all on horsegpt.groups, horsegpt.group_members, horsegpt.group_posts, horsegpt.barn_announcements,
  horsegpt.meet_profiles, horsegpt.meet_choices, horsegpt.fan_scores, horsegpt.fantasy_picks to service_role;

do $$
declare
  v_mine text[] := array[
    'safe_name', 'is_adult_account', 'group_role', 'in_group', 'group_admin', 'group_visible', 'group_slug_for',
    'group_create', 'group_update', 'group_page', 'my_groups', 'group_search', 'group_join', 'group_answer_request',
    'group_invite', 'group_invite_owners', 'group_leave', 'group_set_member', 'group_member_list', 'group_post_add',
    'group_post_list', 'group_post_delete', 'group_chat_send', 'group_chat_messages', 'group_chat_mark_read',
    'group_chat_delete', 'ride_stats', 'my_recent_rides', 'ride_card', 'ride_share', 'ride_stats_share',
    '_barn_people', 'barn_can_announce', 'barn_announcement_for_me', 'my_announce_barns', 'barn_announce',
    'barn_announcements_list', 'guard_meet_profile', 'meet_visible', 'meet_status', 'meet_set', 'meet_cards',
    'meet_choose', 'meet_is_match', 'meet_matches', 'meet_message', 'result_visible', 'fantasy_points', 'pick_key',
    'fan_events', 'fantasy_field', 'fantasy_pick', '_fantasy_total', 'fantasy_my_picks', 'fantasy_leaderboard',
    'fan_classes', 'fan_score_set', 'fan_class_board', 'report_item', 'admin_reports', 'admin_resolve_report',
    'admin_reported_group_item', 'guard_wave5_hidden'];
  v_internal text[] := array['_barn_people', 'group_slug_for', '_fantasy_total', 'guard_meet_profile', 'guard_wave5_hidden'];
  r record;
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_mine) loop
    execute format('revoke all on function %s from public, anon', r.f);
    if r.proname = any (v_internal) then
      execute format('revoke all on function %s from authenticated', r.f);
    else
      execute format('grant execute on function %s to authenticated', r.f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', r.f);
    end if;
  end loop;
end $$;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table this file creates has row-level security on (and forced), and anon has nothing.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['horsegpt.groups', 'horsegpt.group_members', 'horsegpt.group_posts',
    'horsegpt_lockbox.group_messages', 'horsegpt.barn_announcements', 'horsegpt.meet_profiles', 'horsegpt.meet_choices',
    'horsegpt.fan_scores', 'horsegpt.fantasy_picks'] loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from anon', t);
  end loop;
  revoke all on table horsegpt_lockbox.group_messages from authenticated;
end $$;

-- ===== PART: 20261217030000_horsegpt_wave5_learn.sql =====
-- HorseGPT Wave 5: Learn (2026-12-17). Courses and lessons, progress, quizzes, the horse-words glossary, a pattern
-- library with practise mode, a video library, audio lessons and coach voice notes ("arena intercom" v1).
-- Target: Supabase project "HorseGPT APP", schema horsegpt only, plus one new PRIVATE storage bucket (learn-media).
-- Nothing here touches fleet_ops, mail or public. Reuses horsegpt.glossary_terms (adds a topic column).
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   * Courses have lessons. Members open lessons, mark them done and see how far along they are. "Continue where you
--     left off" uses the last lesson they opened. Six original HorseGPT courses are included, each with a 5-question quiz.
--   * Quizzes: questions with 2 to 5 answers. The right answers are never sent to the phone before you answer; scoring
--     happens in the database and every try is saved for that member only. There is also a horse-words quiz.
--   * Glossary: 150+ horse words in our own words, each with a topic (barrel, roping, dressage, health, colors ...).
--   * Patterns: members (and editors) add a pattern or test with the official link, their own steps, and optionally
--     their own copy of the official sheet. That copy is PRIVATE to them (we never copy official test text). A diagram
--     they drew themselves can be shared. Practise mode reads the steps aloud one at a time (done in the browser).
--   * Videos: a YouTube or Vimeo link (played without tracking cookies) or an uploaded video file.
--   * Audio lessons: a lesson can carry an audio file; every lesson can also be read aloud by the browser for free.
--   * Voice notes: a coach records a short voice note for a rider, who plays it in the arena with big buttons.
--     Same rule as messages: riders under 18 only get notes from people they follow or share a team with.
--     Live two-way intercom is NOT part of this.
--   * Anything a member makes starts private (only them, plus their farm team if they pick one). They can ask for it
--     to be shared; a HorseGPT admin checks it and publishes it to everyone. Changing a published item sends it back
--     for a check. No comments or reviews on learning items (kept simple and safe for young riders).
--   * Blocked members never see each other's items; frozen or banned members' items disappear; daily limits stop spam.
--
-- UNDO (run as the database owner; removes everything this file adds)
--   drop policy if exists horsegpt_learn_media_select on storage.objects;
--   drop policy if exists horsegpt_learn_media_insert on storage.objects;
--   drop policy if exists horsegpt_learn_media_update on storage.objects;
--   drop policy if exists horsegpt_learn_media_delete on storage.objects;
--   delete from storage.objects where bucket_id = 'learn-media'; delete from storage.buckets where id = 'learn-media';
--   drop table if exists horsegpt.learn_voice_notes, horsegpt.learn_quiz_attempts, horsegpt.learn_quiz_questions,
--     horsegpt.learn_quizzes, horsegpt.learn_progress, horsegpt.learn_lessons, horsegpt.learn_videos,
--     horsegpt.learn_patterns, horsegpt.learn_courses cascade;
--   drop function if exists horsegpt.learn_item_visible(uuid, uuid, text, timestamptz), horsegpt.learn_course_visible(uuid),
--     horsegpt.learn_course_editable(uuid), horsegpt.learn_quiz_visible(uuid), horsegpt.learn_author_name(uuid),
--     horsegpt.learn_steps_ok(text[]), horsegpt.learn_choices_ok(text[]), horsegpt.learn_guard(),
--     horsegpt.learn_lesson_guard(), horsegpt.learn_lesson_after(), horsegpt.learn_file_ok(text),
--     horsegpt.learn_courses_list(text), horsegpt.learn_continue(int), horsegpt.learn_course_get(text),
--     horsegpt.learn_lessons_list(uuid), horsegpt.learn_lesson_get(text, text), horsegpt.learn_progress_set(uuid, boolean),
--     horsegpt.learn_quiz_get(uuid), horsegpt.learn_quiz_submit(uuid, int[]), horsegpt.learn_attempt_get(uuid),
--     horsegpt.learn_question_add(uuid, text, text[], int, text), horsegpt.learn_question_delete(uuid),
--     horsegpt.learn_questions_for_editor(uuid), horsegpt.glossary_search(text, text, text, int),
--     horsegpt.learn_patterns_list(text), horsegpt.learn_pattern_get(uuid), horsegpt.learn_videos_list(text),
--     horsegpt.learn_video_get(uuid), horsegpt.learn_voice_list(), horsegpt.learn_voice_send(bigint, text, text, int),
--     horsegpt.learn_voice_played(uuid), horsegpt.learn_review_queue(), horsegpt.learn_admin_set(text, uuid, text) cascade;
--   delete from horsegpt.glossary_terms where created_at >= '2026-12-17' ;  -- only if the seeded words must go
--   alter table horsegpt.glossary_terms drop column if exists topic;

-- ===========================================================================
-- 1. TABLES
-- ===========================================================================
create table horsegpt.learn_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 400),
  topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining', 'cutting', 'dressage', 'jumping',
    'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general')),
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  -- null = an original HorseGPT course (added by the database owner)
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  sort int not null default 100 check (sort between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_courses_author_idx on horsegpt.learn_courses (author_id, created_at desc);
create index learn_courses_barn_idx on horsegpt.learn_courses (barn_id) where barn_id is not null;
create index learn_courses_status_idx on horsegpt.learn_courses (status, sort);
create index learn_courses_published_by_idx on horsegpt.learn_courses (published_by);
create index learn_courses_hidden_by_idx on horsegpt.learn_courses (hidden_by);

create table horsegpt.learn_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  position int not null check (position between 1 and 60),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  minutes int not null default 5 check (minutes between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  -- an audio lesson: a file in the learn-media bucket, in the course author's own folder
  audio_path text check (audio_path is null or (char_length(audio_path) <= 300 and audio_path !~ '\.\.')),
  -- an optional video for the lesson (YouTube / Vimeo only)
  video_provider text check (video_provider is null or video_provider in ('youtube', 'vimeo')),
  video_key text check (video_key is null or video_key ~ '^[A-Za-z0-9_-]{6,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slug),
  constraint learn_lessons_video_pair check ((video_provider is null) = (video_key is null))
);
create index learn_lessons_course_idx on horsegpt.learn_lessons (course_id, position);
create index learn_lessons_audio_idx on horsegpt.learn_lessons (audio_path) where audio_path is not null;

create table horsegpt.learn_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id uuid not null references horsegpt.learn_lessons (id) on delete cascade,
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  opened_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (user_id, lesson_id)
);
create index learn_progress_course_idx on horsegpt.learn_progress (user_id, course_id);
create index learn_progress_opened_idx on horsegpt.learn_progress (user_id, opened_at desc);
create index learn_progress_lesson_idx on horsegpt.learn_progress (lesson_id);
create index learn_progress_course_fk_idx on horsegpt.learn_progress (course_id);

-- A quiz belongs to one course (course_id set) or is a HorseGPT quiz on its own (glossary quiz).
create table horsegpt.learn_quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid unique references horsegpt.learn_courses (id) on delete cascade,
  kind text not null default 'course' check (kind in ('course', 'glossary', 'general')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 400),
  created_at timestamptz not null default now(),
  constraint learn_quizzes_kind_course check ((kind = 'course') = (course_id is not null))
);

create or replace function horsegpt.learn_choices_ok(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p), 0) between 2 and 5
     and not exists (select 1 from unnest(p) c where c is null or char_length(btrim(c)) not between 1 and 160);
$$;

create table horsegpt.learn_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  position int not null check (position between 1 and 30),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 300),
  choices text[] not null check (horsegpt.learn_choices_ok(choices)),
  -- 0-based index of the right choice. Members cannot read this column; scoring happens in learn_quiz_submit.
  answer smallint not null check (answer >= 0 and answer < cardinality(choices)),
  explanation text not null default '' check (char_length(explanation) <= 400),
  created_at timestamptz not null default now(),
  unique (quiz_id, position)
);

create table horsegpt.learn_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  score int not null check (score >= 0),
  total int not null check (total between 0 and 30 and score <= total),
  answers smallint[] not null check (cardinality(answers) <= 30),
  created_at timestamptz not null default now()
);
create index learn_quiz_attempts_user_idx on horsegpt.learn_quiz_attempts (user_id, quiz_id, created_at desc);
create index learn_quiz_attempts_quiz_idx on horsegpt.learn_quiz_attempts (quiz_id);

create or replace function horsegpt.learn_steps_ok(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p), 0) <= 60
     and not exists (select 1 from unnest(p) s where s is null or char_length(btrim(s)) not between 1 and 300);
$$;

create table horsegpt.learn_patterns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  discipline text not null default 'other' check (discipline in ('barrel', 'pole_bending', 'reining', 'dressage',
    'horsemanship', 'showmanship', 'equitation', 'trail', 'western_riding', 'ranch_riding', 'jumping', 'eventing', 'other')),
  organization text check (organization is null or char_length(btrim(organization)) between 2 and 40),
  official_url text check (official_url is null or (official_url ~ '^https://[^ ]+$' and char_length(official_url) <= 500)),
  steps text[] not null default '{}' check (horsegpt.learn_steps_ok(steps)),
  notes text not null default '' check (char_length(notes) <= 2000),
  -- the member's own copy of the sheet or diagram (learn-media bucket, their own folder). Private unless file_shared
  -- (only for a diagram they made themselves; never an official test sheet).
  file_path text check (file_path is null or (char_length(file_path) <= 300 and file_path !~ '\.\.')),
  file_name text check (file_name is null or char_length(file_name) <= 120),
  file_shared boolean not null default false,
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_patterns_author_idx on horsegpt.learn_patterns (author_id, created_at desc);
create index learn_patterns_barn_idx on horsegpt.learn_patterns (barn_id) where barn_id is not null;
create index learn_patterns_status_idx on horsegpt.learn_patterns (status, discipline);
create index learn_patterns_file_idx on horsegpt.learn_patterns (file_path) where file_path is not null;
create index learn_patterns_published_by_idx on horsegpt.learn_patterns (published_by);
create index learn_patterns_hidden_by_idx on horsegpt.learn_patterns (hidden_by);

create table horsegpt.learn_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  about text not null default '' check (char_length(about) <= 600),
  topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining', 'cutting', 'dressage', 'jumping',
    'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general')),
  provider text not null check (provider in ('youtube', 'vimeo', 'file')),
  video_key text check (video_key is null or (video_key ~ '^[A-Za-z0-9_-]{11}$' or video_key ~ '^[0-9]{6,12}$')),
  file_path text check (file_path is null or (char_length(file_path) <= 300 and file_path !~ '\.\.')),
  course_id uuid references horsegpt.learn_courses (id) on delete set null,
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learn_videos_source check (
    (provider = 'file' and file_path is not null and video_key is null)
    or (provider = 'youtube' and video_key ~ '^[A-Za-z0-9_-]{11}$' and file_path is null)
    or (provider = 'vimeo' and video_key ~ '^[0-9]{6,12}$' and file_path is null))
);
create index learn_videos_author_idx on horsegpt.learn_videos (author_id, created_at desc);
create index learn_videos_barn_idx on horsegpt.learn_videos (barn_id) where barn_id is not null;
create index learn_videos_status_idx on horsegpt.learn_videos (status, topic);
create index learn_videos_course_idx on horsegpt.learn_videos (course_id) where course_id is not null;
create index learn_videos_file_idx on horsegpt.learn_videos (file_path) where file_path is not null;
create index learn_videos_published_by_idx on horsegpt.learn_videos (published_by);
create index learn_videos_hidden_by_idx on horsegpt.learn_videos (hidden_by);

-- Coach voice notes ("arena intercom" v1: recorded, not live).
create table horsegpt.learn_voice_notes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Voice note' check (char_length(btrim(title)) between 1 and 120),
  file_path text not null check (char_length(file_path) <= 300 and file_path !~ '\.\.'),
  seconds int not null check (seconds between 1 and 600),
  created_at timestamptz not null default now(),
  played_at timestamptz,
  constraint learn_voice_notes_not_self check (coach_id <> rider_id)
);
create index learn_voice_notes_rider_idx on horsegpt.learn_voice_notes (rider_id, created_at desc);
create index learn_voice_notes_coach_idx on horsegpt.learn_voice_notes (coach_id, created_at desc);
create index learn_voice_notes_file_idx on horsegpt.learn_voice_notes (file_path);

-- Glossary: one topic per word (reuses the existing table).
alter table horsegpt.glossary_terms
  add column if not exists topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining',
    'cutting', 'dressage', 'jumping', 'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general'));
create index if not exists glossary_terms_topic_idx on horsegpt.glossary_terms (topic, lower(term));

-- ===========================================================================
-- 2. WHO-CAN-SEE-WHAT helpers
-- ===========================================================================
-- An item (course, pattern or video) is visible to: admins; its author; and, when not hidden and the author is
-- active and not blocked either way, everyone (published) or the farm team it was shared with.
create or replace function horsegpt.learn_item_visible(p_author uuid, p_barn uuid, p_status text, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or (p_author is not null and p_author = (select auth.uid()))
    or (p_hidden is null
        and (p_author is null or (horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)))
        and (p_status = 'published'
             or (p_barn is not null and (horsegpt.barn_can(p_barn, 'any') or horsegpt.is_team_member(p_barn))))));
$$;

create or replace function horsegpt.learn_course_visible(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select horsegpt.learn_item_visible(c.author_id, c.barn_id, c.status, c.hidden_at)
                   from horsegpt.learn_courses c where c.id = p_course), false);
$$;

create or replace function horsegpt.learn_course_editable(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_courses c where c.id = p_course and c.author_id = (select auth.uid())));
$$;

create or replace function horsegpt.learn_quiz_visible(p_quiz uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case when q.course_id is null then horsegpt.is_member() else horsegpt.learn_course_visible(q.course_id) end
                   from horsegpt.learn_quizzes q where q.id = p_quiz), false);
$$;

-- The name shown on a member's item. Young riders' names are never shown.
create or replace function horsegpt.learn_author_name(p_author uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_author is null then 'HorseGPT'
              when horsegpt.is_minor_account(p_author) then 'A HorseGPT member'
              else coalesce(horsegpt.display_name(p_author), 'A HorseGPT member') end;
$$;

-- ===========================================================================
-- 3. GUARDS (who may set which fields, daily limits, own-folder files, slugs)
-- ===========================================================================
create or replace function horsegpt.learn_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := horsegpt.is_admin();
  v_count int;
  v_base text;
  v_path text;
begin
  -- the database owner / server (seed content): no member rules
  if v_uid is null then
    if tg_op = 'UPDATE' then new.updated_at := now(); end if;
    if tg_table_name = 'learn_courses' then
      if new.slug is null then
        new.slug := trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g'));
      end if;
    end if;
    return new;
  end if;
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;

  if tg_op = 'INSERT' then
    if not v_admin then
      if new.author_id is distinct from v_uid then raise exception 'HG_AUTHOR: you can only add items as yourself' using errcode = '42501'; end if;
      if new.status = 'published' or new.published_at is not null or new.published_by is not null then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      execute format('select count(*) from horsegpt.%I t where t.author_id = $1 and t.created_at > now() - interval ''1 day''',
                     tg_table_name) into v_count using v_uid;
      if v_count >= 20 then raise exception 'HG_RATE_LIMIT: 20 a day; try again tomorrow' using errcode = '54000'; end if;
    else
      new.author_id := coalesce(new.author_id, v_uid);
      if new.status = 'published' then new.published_at := now(); new.published_by := v_uid; end if;
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if tg_table_name = 'learn_courses' then
      v_base := left(trim(both '-' from regexp_replace(lower(coalesce(nullif(new.slug, ''), new.title)), '[^a-z0-9]+', '-', 'g')), 60);
      v_base := trim(both '-' from v_base);
      if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'course' else '-course' end; end if;
      new.slug := v_base;
      if exists (select 1 from horsegpt.learn_courses c where c.slug = v_base) then
        new.slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
      end if;
    end if;
  else
    if not v_admin then
      if new.author_id is distinct from old.author_id or new.published_at is distinct from old.published_at
         or new.published_by is distinct from old.published_by or new.hidden_at is distinct from old.hidden_at
         or new.hidden_by is distinct from old.hidden_by or new.created_at is distinct from old.created_at then
        raise exception 'That field cannot be changed' using errcode = '42501';
      end if;
      if new.status = 'published' and old.status <> 'published' then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      -- any change by the author to a published item sends it back for a check
      if old.status = 'published' and new.status = 'published' then new.status := 'submitted'; end if;
    else
      if new.status = 'published' and old.status <> 'published' then new.published_at := now(); new.published_by := v_uid; end if;
      if new.status <> 'published' and old.status = 'published' then new.published_at := null; new.published_by := null; end if;
    end if;
    new.updated_at := now();
  end if;

  if new.barn_id is not null and (tg_op = 'INSERT' or new.barn_id is distinct from old.barn_id)
     and not (horsegpt.barn_can(new.barn_id, 'any') or horsegpt.is_team_member(new.barn_id)) then
    raise exception 'HG_TEAM: you can only share with a farm or team you are on' using errcode = '42501';
  end if;
  -- files must be in the author's own folder (so nobody can point at someone else's private file)
  if tg_table_name in ('learn_patterns', 'learn_videos') then
    v_path := new.file_path;
    if v_path is not null and (tg_op = 'INSERT' or v_path is distinct from old.file_path)
       and split_part(v_path, '/', 1) <> coalesce(new.author_id, v_uid)::text then
      raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger learn_courses_guard before insert or update on horsegpt.learn_courses
  for each row execute function horsegpt.learn_guard();
create trigger learn_patterns_guard before insert or update on horsegpt.learn_patterns
  for each row execute function horsegpt.learn_guard();
create trigger learn_videos_guard before insert or update on horsegpt.learn_videos
  for each row execute function horsegpt.learn_guard();

create or replace function horsegpt.learn_lesson_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_author uuid; v_count int; v_base text;
begin
  if tg_op = 'UPDATE' then
    if new.course_id <> old.course_id then raise exception 'A lesson cannot move to another course' using errcode = '42501'; end if;
    new.updated_at := now();
  end if;
  if tg_op = 'INSERT' then
    if new.position is null then
      select coalesce(max(l.position), 0) + 1 into new.position from horsegpt.learn_lessons l where l.course_id = new.course_id;
    end if;
    if (select count(*) from horsegpt.learn_lessons l where l.course_id = new.course_id) >= 60 then
      raise exception 'HG_LESSON_LIMIT: a course can have up to 60 lessons' using errcode = '54000';
    end if;
  end if;
  if new.slug is null or (tg_op = 'UPDATE' and new.title is distinct from old.title and new.slug = old.slug and v_uid is not null) then
    v_base := left(trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g')), 60);
    v_base := trim(both '-' from v_base);
    if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'lesson' else '-lesson' end; end if;
    new.slug := v_base;
    if exists (select 1 from horsegpt.learn_lessons l where l.course_id = new.course_id and l.slug = v_base and l.id <> new.id) then
      new.slug := v_base || '-' || new.position;
    end if;
  end if;
  if v_uid is null then return new; end if;
  select c.author_id into v_author from horsegpt.learn_courses c where c.id = new.course_id;
  if tg_op = 'INSERT' and not horsegpt.is_admin() then
    select count(*) into v_count from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id
    where c.author_id = v_uid and l.created_at > now() - interval '1 day';
    if v_count >= 60 then raise exception 'HG_RATE_LIMIT: 60 lessons a day; try again tomorrow' using errcode = '54000'; end if;
  end if;
  if new.audio_path is not null and (tg_op = 'INSERT' or new.audio_path is distinct from old.audio_path)
     and split_part(new.audio_path, '/', 1) not in (v_uid::text, coalesce(v_author::text, '')) then
    raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger learn_lessons_guard before insert or update on horsegpt.learn_lessons
  for each row execute function horsegpt.learn_lesson_guard();

-- A member changing a published course's lessons sends the course back for a check.
create or replace function horsegpt.learn_lesson_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_course uuid := case when tg_op = 'DELETE' then old.course_id else new.course_id end;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published';
  end if;
  return null;
end $$;
create trigger learn_lessons_after after insert or update or delete on horsegpt.learn_lessons
  for each row execute function horsegpt.learn_lesson_after();

-- ===========================================================================
-- 4. ROW SECURITY
-- ===========================================================================
alter table horsegpt.learn_courses enable row level security;        alter table horsegpt.learn_courses force row level security;
alter table horsegpt.learn_lessons enable row level security;        alter table horsegpt.learn_lessons force row level security;
alter table horsegpt.learn_progress enable row level security;       alter table horsegpt.learn_progress force row level security;
alter table horsegpt.learn_quizzes enable row level security;        alter table horsegpt.learn_quizzes force row level security;
alter table horsegpt.learn_quiz_questions enable row level security; alter table horsegpt.learn_quiz_questions force row level security;
alter table horsegpt.learn_quiz_attempts enable row level security;  alter table horsegpt.learn_quiz_attempts force row level security;
alter table horsegpt.learn_patterns enable row level security;       alter table horsegpt.learn_patterns force row level security;
alter table horsegpt.learn_videos enable row level security;         alter table horsegpt.learn_videos force row level security;
alter table horsegpt.learn_voice_notes enable row level security;    alter table horsegpt.learn_voice_notes force row level security;

create policy learn_courses_select on horsegpt.learn_courses for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_courses_insert on horsegpt.learn_courses for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_courses_update on horsegpt.learn_courses for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_courses_delete on horsegpt.learn_courses for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_lessons_select on horsegpt.learn_lessons for select to authenticated
  using (horsegpt.learn_course_visible(course_id));
create policy learn_lessons_insert on horsegpt.learn_lessons for insert to authenticated
  with check (horsegpt.learn_course_editable(course_id));
create policy learn_lessons_update on horsegpt.learn_lessons for update to authenticated
  using (horsegpt.learn_course_editable(course_id)) with check (horsegpt.learn_course_editable(course_id));
create policy learn_lessons_delete on horsegpt.learn_lessons for delete to authenticated
  using (horsegpt.learn_course_editable(course_id));

create policy learn_progress_select on horsegpt.learn_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy learn_progress_delete on horsegpt.learn_progress for delete to authenticated
  using (user_id = (select auth.uid()));

create policy learn_quizzes_select on horsegpt.learn_quizzes for select to authenticated
  using (horsegpt.learn_quiz_visible(id));
create policy learn_quiz_questions_select on horsegpt.learn_quiz_questions for select to authenticated
  using (horsegpt.learn_quiz_visible(quiz_id));
create policy learn_quiz_attempts_select on horsegpt.learn_quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

create policy learn_patterns_select on horsegpt.learn_patterns for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_patterns_insert on horsegpt.learn_patterns for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_patterns_update on horsegpt.learn_patterns for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_patterns_delete on horsegpt.learn_patterns for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_videos_select on horsegpt.learn_videos for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_videos_insert on horsegpt.learn_videos for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_videos_update on horsegpt.learn_videos for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_videos_delete on horsegpt.learn_videos for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_voice_notes_select on horsegpt.learn_voice_notes for select to authenticated
  using (horsegpt.is_member() and (
    (coach_id = (select auth.uid()) and not horsegpt.blocked_either(rider_id))
    or (rider_id = (select auth.uid()) and not horsegpt.blocked_either(coach_id) and horsegpt.account_active(coach_id))));
create policy learn_voice_notes_delete on horsegpt.learn_voice_notes for delete to authenticated
  using (coach_id = (select auth.uid()) or rider_id = (select auth.uid()));

-- ===========================================================================
-- 5. FUNCTIONS members call (read functions run as the member, so the row rules above apply)
-- ===========================================================================
create or replace function horsegpt.learn_courses_list(p_topic text default null)
returns table (id uuid, slug text, title text, summary text, topic text, level text, status text, mine boolean,
               author_name text, lesson_count int, done_count int, minutes int, last_opened_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.title, c.summary, c.topic, c.level, c.status, c.author_id = (select auth.uid()),
         horsegpt.learn_author_name(c.author_id),
         (select count(*)::int from horsegpt.learn_lessons l where l.course_id = c.id),
         (select count(*)::int from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()) and p.done_at is not null),
         (select coalesce(sum(l.minutes), 0)::int from horsegpt.learn_lessons l where l.course_id = c.id),
         (select max(p.opened_at) from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()))
  from horsegpt.learn_courses c
  where (p_topic is null or c.topic = p_topic)
  order by (c.author_id is null) desc, c.status = 'published' desc, c.sort, c.created_at desc
  limit 300;
$$;

-- Courses started and not finished, newest first, with the next lesson to open.
create or replace function horsegpt.learn_continue(p_limit int default 3)
returns table (course_slug text, course_title text, lesson_slug text, lesson_title text, lesson_position int,
               lesson_count int, done_count int, opened_at timestamptz)
language sql stable set search_path = '' as $$
  with mine as (
    select p.course_id, max(p.opened_at) as opened_at, count(*) filter (where p.done_at is not null)::int as done
    from horsegpt.learn_progress p where p.user_id = (select auth.uid()) group by p.course_id),
  totals as (select l.course_id, count(*)::int as n from horsegpt.learn_lessons l group by l.course_id)
  select c.slug, c.title, nx.slug, nx.title, nx.position, t.n, m.done, m.opened_at
  from mine m
  join horsegpt.learn_courses c on c.id = m.course_id
  join totals t on t.course_id = c.id
  cross join lateral (
    select l.slug, l.title, l.position from horsegpt.learn_lessons l
    where l.course_id = c.id
      and not exists (select 1 from horsegpt.learn_progress p where p.lesson_id = l.id and p.user_id = (select auth.uid()) and p.done_at is not null)
    order by l.position, l.created_at limit 1) nx
  where m.done < t.n
  order by m.opened_at desc
  limit least(greatest(coalesce(p_limit, 3), 1), 20);
$$;

create or replace function horsegpt.learn_course_get(p_slug text)
returns table (id uuid, slug text, title text, summary text, topic text, level text, status text, mine boolean,
               can_edit boolean, author_name text, barn_id uuid, barn_name text, hidden boolean, quiz_id uuid,
               quiz_questions int, best_score int, best_total int, created_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.title, c.summary, c.topic, c.level, c.status, c.author_id = (select auth.uid()),
         horsegpt.learn_course_editable(c.id), horsegpt.learn_author_name(c.author_id), c.barn_id,
         (select p.name from horsegpt.profiles p where p.id = c.barn_id), c.hidden_at is not null,
         q.id, (select count(*)::int from horsegpt.learn_quiz_questions qq where qq.quiz_id = q.id),
         b.score, b.total, c.created_at
  from horsegpt.learn_courses c
  left join horsegpt.learn_quizzes q on q.course_id = c.id
  left join lateral (select a.score, a.total from horsegpt.learn_quiz_attempts a
                     where a.quiz_id = q.id and a.user_id = (select auth.uid())
                     order by a.score desc, a.created_at desc limit 1) b on true
  where c.slug = p_slug;
$$;

create or replace function horsegpt.learn_lessons_list(p_course uuid)
returns table (id uuid, slug text, "position" int, title text, minutes int, has_audio boolean, has_video boolean,
               done boolean, opened boolean)
language sql stable set search_path = '' as $$
  select l.id, l.slug, l.position, l.title, l.minutes, l.audio_path is not null, l.video_key is not null,
         coalesce(p.done_at is not null, false), p.lesson_id is not null
  from horsegpt.learn_lessons l
  left join horsegpt.learn_progress p on p.lesson_id = l.id and p.user_id = (select auth.uid())
  where l.course_id = p_course
  order by l.position, l.created_at;
$$;

create or replace function horsegpt.learn_lesson_get(p_course_slug text, p_lesson_slug text)
returns table (id uuid, course_id uuid, course_slug text, course_title text, slug text, "position" int, title text,
               minutes int, body text, audio_path text, video_provider text, video_key text, done boolean,
               lesson_number int, lesson_count int, prev_slug text, prev_title text, next_slug text, next_title text,
               can_edit boolean, quiz_id uuid)
language sql stable set search_path = '' as $$
  with c as (select c.id, c.slug, c.title from horsegpt.learn_courses c where c.slug = p_course_slug),
  ls as (select l.*, row_number() over (order by l.position, l.created_at)::int as n,
                lag(l.slug) over (order by l.position, l.created_at) as prev_slug,
                lag(l.title) over (order by l.position, l.created_at) as prev_title,
                lead(l.slug) over (order by l.position, l.created_at) as next_slug,
                lead(l.title) over (order by l.position, l.created_at) as next_title,
                count(*) over ()::int as total
         from horsegpt.learn_lessons l join c on c.id = l.course_id)
  select ls.id, c.id, c.slug, c.title, ls.slug, ls.position, ls.title, ls.minutes, ls.body, ls.audio_path,
         ls.video_provider, ls.video_key,
         exists (select 1 from horsegpt.learn_progress p where p.lesson_id = ls.id and p.user_id = (select auth.uid()) and p.done_at is not null),
         ls.n, ls.total, ls.prev_slug, ls.prev_title, ls.next_slug, ls.next_title,
         horsegpt.learn_course_editable(c.id), (select q.id from horsegpt.learn_quizzes q where q.course_id = c.id)
  from ls join c on true
  where ls.slug = p_lesson_slug;
$$;

-- Opened (p_done null), done (true) or not done (false). Only for lessons the member can see.
create or replace function horsegpt.learn_progress_set(p_lesson uuid, p_done boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_course uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select l.course_id into v_course from horsegpt.learn_lessons l where l.id = p_lesson;
  if v_course is null or not horsegpt.learn_course_visible(v_course) then
    raise exception 'HG_NOT_FOUND: that lesson is not available' using errcode = '42501';
  end if;
  insert into horsegpt.learn_progress as p (user_id, lesson_id, course_id, opened_at, done_at)
  values (v_uid, p_lesson, v_course, now(), case when p_done then now() end)
  on conflict (user_id, lesson_id) do update
    set opened_at = now(),
        done_at = case when p_done is null then p.done_at when p_done then coalesce(p.done_at, now()) else null end;
end $$;

create or replace function horsegpt.learn_quiz_get(p_quiz uuid)
returns table (id uuid, title text, summary text, kind text, course_slug text, course_title text, questions jsonb,
               best_score int, best_total int, attempts int)
language sql stable set search_path = '' as $$
  select q.id, q.title, q.summary, q.kind, c.slug, c.title,
         coalesce((select jsonb_agg(jsonb_build_object('id', qq.id, 'position', qq.position, 'prompt', qq.prompt, 'choices', qq.choices)
                                    order by qq.position)
                   from horsegpt.learn_quiz_questions qq where qq.quiz_id = q.id), '[]'::jsonb),
         b.score, b.total,
         (select count(*)::int from horsegpt.learn_quiz_attempts a where a.quiz_id = q.id and a.user_id = (select auth.uid()))
  from horsegpt.learn_quizzes q
  left join horsegpt.learn_courses c on c.id = q.course_id
  left join lateral (select a.score, a.total from horsegpt.learn_quiz_attempts a
                     where a.quiz_id = q.id and a.user_id = (select auth.uid())
                     order by a.score desc, a.created_at desc limit 1) b on true
  where q.id = p_quiz;
$$;

-- Score a try and save it. p_answers: the chosen answer per question in order (0-based; -1 = skipped).
create or replace function horsegpt.learn_quiz_submit(p_quiz uuid, p_answers int[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_total int; v_score int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if not horsegpt.learn_quiz_visible(p_quiz) then raise exception 'HG_NOT_FOUND: that quiz is not available' using errcode = '42501'; end if;
  if coalesce(cardinality(p_answers), 0) > 30 then raise exception 'Too many answers' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_quiz_attempts a where a.user_id = v_uid and a.created_at > now() - interval '1 day') >= 300 then
    raise exception 'HG_RATE_LIMIT: 300 quiz tries a day; try again tomorrow' using errcode = '54000';
  end if;
  select count(*)::int, count(*) filter (where p_answers[q.n] = q.answer)::int into v_total, v_score
  from (select qq.answer, row_number() over (order by qq.position) as n
        from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz) q;
  if v_total = 0 then raise exception 'HG_EMPTY_QUIZ: this quiz has no questions yet' using errcode = '22023'; end if;
  insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, score, total, answers)
  values (v_uid, p_quiz, v_score, v_total,
          (select coalesce(array_agg(coalesce(p_answers[i], -1)::smallint order by i), '{}')
           from generate_series(1, v_total) i))
  returning id into v_id;
  return v_id;
end $$;

-- One of the member's own tries, with the right answers and explanations (only after answering).
create or replace function horsegpt.learn_attempt_get(p_attempt uuid)
returns table (quiz_id uuid, score int, total int, created_at timestamptz, results jsonb)
language sql stable security definer set search_path = '' as $$
  select a.quiz_id, a.score, a.total, a.created_at,
         coalesce((select jsonb_agg(jsonb_build_object('position', q.n, 'prompt', q.prompt, 'choices', q.choices,
                                      'chosen', a.answers[q.n], 'correct', q.answer, 'explanation', q.explanation) order by q.n)
                   from (select qq.prompt, qq.choices, qq.answer, qq.explanation, row_number() over (order by qq.position)::int as n
                         from horsegpt.learn_quiz_questions qq where qq.quiz_id = a.quiz_id) q), '[]'::jsonb)
  from horsegpt.learn_quiz_attempts a
  where a.id = p_attempt and a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Course authors add quiz questions (the course quiz is made on the first one).
create or replace function horsegpt.learn_question_add(p_course uuid, p_prompt text, p_choices text[], p_answer int,
  p_explanation text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_quiz uuid; v_id uuid; v_pos int; v_title text;
begin
  if not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: only the course author can add questions' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
       join horsegpt.learn_courses c on c.id = q.course_id
       where c.author_id = (select auth.uid()) and qq.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 questions a day; try again tomorrow' using errcode = '54000';
  end if;
  select q.id into v_quiz from horsegpt.learn_quizzes q where q.course_id = p_course;
  if v_quiz is null then
    select c.title into v_title from horsegpt.learn_courses c where c.id = p_course;
    insert into horsegpt.learn_quizzes (course_id, kind, title) values (p_course, 'course', left('Quiz: ' || v_title, 120))
    returning id into v_quiz;
  end if;
  select coalesce(max(qq.position), 0) + 1 into v_pos from horsegpt.learn_quiz_questions qq where qq.quiz_id = v_quiz;
  if v_pos > 20 then raise exception 'HG_QUESTION_LIMIT: a quiz can have up to 20 questions' using errcode = '54000'; end if;
  insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation)
  values (v_quiz, v_pos, btrim(p_prompt), (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality u(c, o)),
          p_answer, coalesce(btrim(p_explanation), ''))
  returning id into v_id;
  if not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = p_course and status = 'published';
  end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_question_delete(p_question uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_course uuid;
begin
  select q.course_id into v_course from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
  where qq.id = p_question;
  if v_course is null and not horsegpt.is_admin() then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_course is not null and not horsegpt.learn_course_editable(v_course) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  delete from horsegpt.learn_quiz_questions where id = p_question;
  if v_course is not null and not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published';
  end if;
end $$;

-- The course author's view of their questions, with answers.
create or replace function horsegpt.learn_questions_for_editor(p_course uuid)
returns table (id uuid, "position" int, prompt text, choices text[], answer int, explanation text)
language sql stable security definer set search_path = '' as $$
  select qq.id, qq.position, qq.prompt, qq.choices, qq.answer::int, qq.explanation
  from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
  where q.course_id = p_course and horsegpt.learn_course_editable(p_course)
  order by qq.position;
$$;

create or replace function horsegpt.glossary_search(p_q text default null, p_letter text default null,
  p_topic text default null, p_limit int default 400)
returns table (id uuid, term text, meaning text, topic text, source_url text)
language sql stable set search_path = '' as $$
  select g.id, g.term, g.meaning, g.topic, g.source_url
  from horsegpt.glossary_terms g
  where g.language = 'en'
    and (p_topic is null or g.topic = p_topic)
    and (p_letter is null or upper(left(g.term, 1)) = upper(left(p_letter, 1))
         or (p_letter = '#' and left(g.term, 1) !~ '^[A-Za-z]'))
    and (nullif(btrim(p_q), '') is null
         or g.term ilike '%' || btrim(p_q) || '%' or g.meaning ilike '%' || btrim(p_q) || '%')
  order by (nullif(btrim(p_q), '') is not null and lower(g.term) = lower(btrim(p_q))) desc,
           (nullif(btrim(p_q), '') is not null and g.term ilike btrim(p_q) || '%') desc,
           lower(g.term)
  limit least(greatest(coalesce(p_limit, 400), 1), 600);
$$;

create or replace function horsegpt.learn_patterns_list(p_discipline text default null)
returns table (id uuid, title text, discipline text, organization text, official_url text, step_count int, status text,
               mine boolean, author_name text, has_file boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.title, p.discipline, p.organization, p.official_url, cardinality(p.steps), p.status,
         p.author_id = (select auth.uid()), horsegpt.learn_author_name(p.author_id), p.file_path is not null, p.created_at
  from horsegpt.learn_patterns p
  where p_discipline is null or p.discipline = p_discipline
  order by (p.author_id = (select auth.uid())) desc, (p.author_id is null) desc, p.created_at desc
  limit 300;
$$;

-- The file path is only returned to people who may open it (the author, admins, or a shared own-made diagram).
create or replace function horsegpt.learn_pattern_get(p_id uuid)
returns table (id uuid, title text, discipline text, organization text, official_url text, steps text[], notes text,
               file_path text, file_name text, file_shared boolean, status text, mine boolean, author_name text,
               barn_id uuid, barn_name text, hidden boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.title, p.discipline, p.organization, p.official_url, p.steps, p.notes,
         case when p.author_id = (select auth.uid()) or p.file_shared or horsegpt.is_admin() then p.file_path end,
         case when p.author_id = (select auth.uid()) or p.file_shared or horsegpt.is_admin() then p.file_name end,
         p.file_shared, p.status, p.author_id = (select auth.uid()), horsegpt.learn_author_name(p.author_id),
         p.barn_id, (select pr.name from horsegpt.profiles pr where pr.id = p.barn_id), p.hidden_at is not null, p.created_at
  from horsegpt.learn_patterns p where p.id = p_id;
$$;

create or replace function horsegpt.learn_videos_list(p_topic text default null)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, status text, mine boolean,
               author_name text, course_slug text, course_title text, created_at timestamptz)
language sql stable set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider, v.video_key, v.status, v.author_id = (select auth.uid()),
         horsegpt.learn_author_name(v.author_id), c.slug, c.title, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id
  where p_topic is null or v.topic = p_topic
  order by (v.author_id = (select auth.uid())) desc, v.status = 'published' desc, v.created_at desc
  limit 300;
$$;

create or replace function horsegpt.learn_video_get(p_id uuid)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, file_path text, status text,
               mine boolean, author_name text, barn_id uuid, barn_name text, course_slug text, course_title text,
               hidden boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider, v.video_key, v.file_path, v.status,
         v.author_id = (select auth.uid()), horsegpt.learn_author_name(v.author_id), v.barn_id,
         (select pr.name from horsegpt.profiles pr where pr.id = v.barn_id), c.slug, c.title, v.hidden_at is not null, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id
  where v.id = p_id;
$$;

create or replace function horsegpt.learn_voice_list()
returns table (id uuid, direction text, other_name text, other_member_no bigint, title text, file_path text,
               seconds int, created_at timestamptz, played_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, case when n.rider_id = (select auth.uid()) then 'in' else 'out' end,
         horsegpt.learn_author_name(case when n.rider_id = (select auth.uid()) then n.coach_id else n.rider_id end),
         (select a.member_no from horsegpt.accounts a
          where a.user_id = case when n.rider_id = (select auth.uid()) then n.coach_id else n.rider_id end),
         n.title, n.file_path, n.seconds, n.created_at, n.played_at
  from horsegpt.learn_voice_notes n
  where horsegpt.is_member()
    and ((n.coach_id = (select auth.uid()) and not horsegpt.blocked_either(n.rider_id))
      or (n.rider_id = (select auth.uid()) and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)))
  order by n.created_at desc
  limit 200;
$$;

-- A coach sends a recorded voice note to a rider by member number. Same rules as direct messages.
create or replace function horsegpt.learn_voice_send(p_rider_no bigint, p_title text, p_path text, p_seconds int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.dm_can_message(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  if v_rule = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: riders under 18 only get notes from people they follow or share a team with' using errcode = '42501';
  end if;
  if v_rule <> 'ok' then raise exception 'HG_UNAVAILABLE: that member cannot get notes right now' using errcode = '42501'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text or p_path ~ '\.\.'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'learn-media' and o.name = p_path) then
    raise exception 'HG_FILE: record the note again' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.learn_voice_notes n where n.coach_id = v_uid and n.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_RATE_LIMIT: 50 voice notes a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.learn_voice_notes (coach_id, rider_id, title, file_path, seconds)
  values (v_uid, v_rider, coalesce(nullif(btrim(p_title), ''), 'Voice note'), p_path, p_seconds)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.learn_voice_played(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.learn_voice_notes set played_at = coalesce(played_at, now())
  where id = p_id and rider_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Admins: items members asked to share with everyone.
create or replace function horsegpt.learn_review_queue()
returns table (kind text, id uuid, title text, author_name text, created_at timestamptz, link text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    select 'course'::text, c.id, c.title, horsegpt.learn_author_name(c.author_id), c.updated_at, '/learn/courses/' || c.slug
    from horsegpt.learn_courses c where c.status = 'submitted' and c.hidden_at is null
    union all
    select 'pattern', p.id, p.title, horsegpt.learn_author_name(p.author_id), p.updated_at, '/learn/patterns/' || p.id
    from horsegpt.learn_patterns p where p.status = 'submitted' and p.hidden_at is null
    union all
    select 'video', v.id, v.title, horsegpt.learn_author_name(v.author_id), v.updated_at, '/learn/videos/' || v.id
    from horsegpt.learn_videos v where v.status = 'submitted' and v.hidden_at is null
    order by 5
    limit 200;
end $$;

-- Admins: publish, send back to the author (unpublish), hide or show an item.
create or replace function horsegpt.learn_admin_set(p_kind text, p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_table text := case p_kind when 'course' then 'learn_courses' when 'pattern' then 'learn_patterns'
                                     when 'video' then 'learn_videos' end;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if v_table is null or p_action not in ('publish', 'unpublish', 'hide', 'show') then
    raise exception 'Unknown item or action' using errcode = '22023';
  end if;
  if p_kind = 'pattern' and p_action = 'publish'
     and exists (select 1 from horsegpt.learn_patterns p where p.id = p_id and p.official_url is null and p.organization is not null) then
    raise exception 'HG_NEEDS_LINK: add the official link before publishing' using errcode = '22023';
  end if;
  execute format(case p_action
    when 'publish' then 'update horsegpt.%I set status = ''published'' where id = $1 and status <> ''published'''
    when 'unpublish' then 'update horsegpt.%I set status = ''draft'' where id = $1'
    when 'hide' then 'update horsegpt.%I set hidden_at = now(), hidden_by = $2 where id = $1'
    else 'update horsegpt.%I set hidden_at = null, hidden_by = null where id = $1' end, v_table)
  using p_id, (select auth.uid());
  insert into horsegpt.audit_log (actor, action, target_kind, target_id)
  values ((select auth.uid()), 'learn_' || p_action, 'learn_' || p_kind, p_id::text);
end $$;

-- Storage: may the signed-in member open this learn-media file?
create or replace function horsegpt.learn_file_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_lessons l where l.audio_path = p_name and horsegpt.learn_course_visible(l.course_id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name
               and horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at))
    or exists (select 1 from horsegpt.learn_patterns p where p.file_path = p_name and p.file_shared
               and horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at))
    or exists (select 1 from horsegpt.learn_voice_notes n where n.file_path = p_name and n.rider_id = (select auth.uid())
               and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)));
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('learn-media', 'learn-media', false, 209715200,
        array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav',
              'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy horsegpt_learn_media_select on storage.objects for select to authenticated
  using (bucket_id = 'learn-media'
         and (((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member()) or horsegpt.learn_file_ok(name)));
create policy horsegpt_learn_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_learn_media_update on storage.objects for update to authenticated
  using (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_learn_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===========================================================================
-- 6. STARTER CONTENT: original HorseGPT courses, lessons and quizzes (our own words; general, no medical dosing).
--    Safe to run again: every insert skips rows that are already there.
-- ===========================================================================
insert into horsegpt.learn_courses (id, slug, title, summary, topic, level, status, published_at, sort) values
('a1e40000-0000-4000-8000-000000000001', 'barrel-racing-basics', 'Barrel racing basics',
 'The cloverleaf pattern, your position, rating and the pocket, slow work, and caring for a barrel horse.', 'barrel', 'beginner', 'published', now(), 10),
('a1e40000-0000-4000-8000-000000000002', 'reading-a-pedigree', 'Reading a pedigree',
 'How to read a horse''s family tree: sire, dam and damsire, registry papers, linebreeding, and what papers can''t tell you.', 'breeding', 'beginner', 'published', now(), 20),
('a1e40000-0000-4000-8000-000000000003', 'daily-health-check', 'Daily health check',
 'A five-minute check you can do every day: eating, drinking, manure, eyes, legs, feet, vital signs, and when to call the vet.', 'health', 'beginner', 'published', now(), 30),
('a1e40000-0000-4000-8000-000000000004', 'trailer-loading-and-hauling-safety', 'Trailer loading and hauling safety',
 'Checking the trailer, teaching a calm load, tying and doors, driving with horses, and long hauls.', 'safety', 'beginner', 'published', now(), 40),
('a1e40000-0000-4000-8000-000000000005', 'feeding-basics', 'Feeding basics',
 'Forage first, water and salt, grain, changing feed safely, and reading body condition.', 'care', 'beginner', 'published', now(), 50),
('a1e40000-0000-4000-8000-000000000006', 'show-day-prep', 'Show day prep',
 'The week before, what to pack, checking in, warm-up ring manners, and taking care of your horse after your class.', 'showing', 'beginner', 'published', now(), 60)
on conflict do nothing;

insert into horsegpt.learn_lessons (id, course_id, position, slug, title, minutes, body) values
-- Barrel racing basics
('a1e40000-0000-4000-8200-000000000011', 'a1e40000-0000-4000-8000-000000000001', 1, 'the-cloverleaf-pattern', 'The cloverleaf pattern', 4, $b$Barrel racing is run on a pattern of three barrels set in a triangle. You ride around each barrel once, then run straight home. From above, your path looks like a three-leaf clover, which is why it is called the cloverleaf pattern.

You can start at either the right or the left barrel:

- **Right barrel first:** turn right around the first barrel, then cross over and turn left around the second, then turn left around the third barrel at the far end.
- **Left barrel first:** the mirror image. Turn left at the first barrel, then right at the second and right at the third.

After the third barrel you run straight down the middle of the arena and back across the timer line. The clock starts and stops when you cross that line, usually by breaking an electric-eye beam.

Two rules to know from the start. Going off pattern (for example, circling a barrel the wrong way) usually means no time. Knocking a barrel over usually adds a penalty, often five seconds. Each association writes its own rules, so read the rulebook for the races you enter.$b$),
('a1e40000-0000-4000-8200-000000000012', 'a1e40000-0000-4000-8000-000000000001', 2, 'your-position-in-the-saddle', 'Your position in the saddle', 4, $b$A balanced rider makes it easier for the horse to run and turn.

- **Sit deep and centered.** Keep your weight in the middle of the saddle, with your heels down and your legs under you, not pushed forward.
- **Look where you are going.** Your eyes lead your body. Look at the spot past the barrel where you want to finish the turn, not at the barrel itself.
- **Hold the horn in the turn.** Many riders hold the saddle horn with the outside hand during the turn so they stay square and don't pull the horse off balance.
- **Use your inside hand low and wide.** Guide the horse's nose around the turn without pulling it into the barrel.
- **Stay quiet up the alley and between barrels.** Let the horse run in a straight line; don't sway or kick every stride.

Ride the pattern slowly at first and check yourself: are you sitting square when you start each turn? Ask a trainer or a friend to video a slow run so you can see your position from the side.$b$),
('a1e40000-0000-4000-8200-000000000013', 'a1e40000-0000-4000-8000-000000000001', 3, 'rating-and-the-pocket', 'Rating and the pocket', 5, $b$Two words come up in every barrel lesson: **rate** and **pocket**.

**Rate** is when the horse gathers itself and shortens its stride before the turn. A horse that rates well slows down just enough to turn tight without stopping. A horse that doesn't rate runs past the barrel and has to come back for it, which costs time.

The **pocket** is the space you leave between your horse and the barrel as you start the turn. You aim for a spot a little to the side of the barrel, so the horse has room to bend around it. Too little room and you are more likely to knock the barrel. Too much and the turn is wide and slow.

How riders help a horse rate:

- Sit down in the saddle as you get close to the barrel.
- Say a quiet word, such as "whoa" or "easy", the same way every time.
- Pick up the inside rein just before the turn, then release when the horse is bending around.

Practice the pocket at a walk and trot first. Speed comes later, once the horse knows the shape of the turn.$b$),
('a1e40000-0000-4000-8200-000000000014', 'a1e40000-0000-4000-8000-000000000001', 4, 'slow-work-builds-fast-runs', 'Slow work builds fast runs', 4, $b$Most barrel training happens slowly. Running the pattern at full speed every ride makes many horses nervous and sloppy, and it is hard on their legs.

Good slow work includes:

- **Walking and trotting the pattern** so the horse learns each turn and stays soft in your hands.
- **Circles and bending** away from the barrels to keep the horse supple on both sides.
- **Stops and backing up** so the horse listens when you sit down.
- **Long trotting outside** to build fitness and wind without pounding on the pattern.

A common plan is to make most rides slow and save full runs for competitions and the odd tune-up. Every horse is different, so work with a trainer on how often your horse should run.

Keep notes about each ride: what you worked on, how the horse felt, and any problems. Over a few weeks the notes show you what helps your horse most.$b$),
('a1e40000-0000-4000-8200-000000000015', 'a1e40000-0000-4000-8000-000000000001', 5, 'caring-for-a-barrel-horse', 'Caring for a barrel horse', 4, $b$Barrel horses sprint, turn hard and haul a lot. A few habits help keep them sound and happy.

- **Warm up and cool down.** Walk and trot for several minutes before you lope or run, and walk until the horse's breathing is back to normal afterward.
- **Check legs every day.** Feel for heat, swelling or cuts, especially after a run. Know what your horse's legs feel like on a normal day.
- **Protect the legs.** Many riders use splint boots and bell boots when running. Make sure boots fit and are clean.
- **Keep up with the farrier.** Turning on hard ground is tough on feet. Ask your farrier how often your horse needs trimming or shoes.
- **Watch the ground.** Deep, hard or uneven arena ground raises the risk of injury.
- **Give days off.** Rest days and turnout help the body and mind.

If your horse suddenly runs worse, refuses a turn or seems sore, it may be pain, not attitude. Ask your vet to check before you push harder.$b$),

-- Reading a pedigree
('a1e40000-0000-4000-8200-000000000021', 'a1e40000-0000-4000-8000-000000000002', 1, 'what-a-pedigree-shows', 'What a pedigree shows', 4, $b$A pedigree is a horse's family tree. It shows the horse's parents, grandparents and older ancestors, usually going back three to five generations.

Most pedigrees are drawn sideways:

- The horse itself is on the left.
- The **sire** (father) is on the top branch.
- The **dam** (mother) is on the bottom branch.
- Each branch then splits again into that horse's own sire and dam.

So the top half of a pedigree is the sire's family, and the bottom half is the dam's family.

People read pedigrees to learn what a horse was bred to do. A horse whose family has many good cutting horses was likely bred for cutting. A horse with many racing ancestors was probably bred for speed.

In HorseGPT, open any horse and look at its pedigree. Tap a name to jump to that ancestor's own record.$b$),
('a1e40000-0000-4000-8200-000000000022', 'a1e40000-0000-4000-8000-000000000002', 2, 'sire-dam-and-damsire', 'Sire, dam and damsire', 4, $b$Three names on a pedigree get the most attention.

- **Sire:** the father. A stallion may have hundreds of foals, so there is often a lot of information about what his foals have done.
- **Dam:** the mother. A mare usually has far fewer foals, so each one says a lot about her.
- **Damsire** (also called the **broodmare sire**): the father of the dam. People pay attention to the damsire because some stallions are known for siring daughters who become very good mothers.

When someone says a horse is "by" a stallion, they mean the stallion is its sire. When they say a horse is "out of" a mare, they mean the mare is its dam. So "by Sample Stallion, out of Sample Mare" names both parents.

The **produce record** is the list of a mare's foals and what they did. A mare with several winning foals is often called a good producer.$b$),
('a1e40000-0000-4000-8200-000000000023', 'a1e40000-0000-4000-8000-000000000002', 3, 'names-numbers-and-registries', 'Names, numbers and registries', 4, $b$Breed registries keep the official records for their breed. In the US that includes groups such as the American Quarter Horse Association, the American Paint Horse Association and The Jockey Club for Thoroughbreds.

When a foal is registered, it gets:

- A **registered name**, often a mix of its parents' names. Registered names are usually limited in length and must be unique in that registry.
- A **registration number**.
- Recorded **color, markings, sex and foaling date**.

Around the barn a horse usually has a shorter **barn name**. "Rio" might be registered as something much longer.

Many registries count every horse's age from January 1, whatever its real birthday. So a foal born in May becomes a yearling the next January 1.

Always check names carefully. Two horses can have very similar names, and spelling matters when you look up records.$b$),
('a1e40000-0000-4000-8200-000000000024', 'a1e40000-0000-4000-8000-000000000002', 4, 'looking-for-patterns', 'Looking for patterns', 5, $b$Once you can read a pedigree, look for names that show up more than once.

**Linebreeding** means the same ancestor appears more than once in a horse's pedigree, usually a few generations back. Breeders do this to try to keep traits of a famous horse. When the same horse appears very close up (for example, as a grandparent on both sides), people call it **inbreeding**, which carries more risk of passing on problems.

Some useful questions:

- Which stallions appear on both the sire's side and the dam's side?
- Are there famous performers in the first two or three generations?
- Did the dam's other foals do well?

Some breeds also have known genetic conditions. For example, there are DNA tests for several conditions in stock horse breeds. If you are buying or breeding, ask the seller for test results and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000025', 'a1e40000-0000-4000-8000-000000000002', 5, 'what-a-pedigree-cant-tell-you', 'What a pedigree can''t tell you', 3, $b$A pedigree tells you what a horse was bred for. It does not tell you what the horse is like.

Things a pedigree can't show:

- Whether the horse is sound and healthy today.
- How it was trained and handled.
- Its temperament and whether it suits your riding.
- How it moves and whether its build suits your sport.

A horse with famous parents can be ordinary, and a horse with a plain pedigree can be a champion. Use the pedigree as one piece of the picture, together with the horse's own record, a vet check, and riding the horse yourself.

When HorseGPT shows facts about a horse, such as earnings or results, it shows where each fact came from. Tap the source to check it.$b$),

-- Daily health check
('a1e40000-0000-4000-8200-000000000031', 'a1e40000-0000-4000-8000-000000000003', 1, 'why-a-daily-check-matters', 'Why a daily check matters', 3, $b$Horses can't tell you when something is wrong, and some problems get worse quickly. A short check every day helps you notice changes early.

The most important thing is knowing what is **normal for your horse**. Every horse is a little different: how much it usually eats, how it stands, how its legs feel. Once you know normal, anything different stands out.

A good daily check takes about five minutes:

1. Look at the horse from a distance first. Is it standing and acting like usual?
2. Check feed, water and manure.
3. Look at the eyes, nose and coat.
4. Run your hands down each leg and pick out the feet.

Do the check at the same time every day, such as at feeding. Write down anything unusual with the date. You can keep these notes on your horse's record in HorseGPT and share them with your vet.$b$),
('a1e40000-0000-4000-8200-000000000032', 'a1e40000-0000-4000-8000-000000000003', 2, 'eating-drinking-and-manure', 'Eating, drinking and manure', 4, $b$What goes in and what comes out tells you a lot.

**Eating.** Did the horse finish its feed and hay like usual? A horse that leaves food it normally eats may be sick or in pain.

**Drinking.** Check that water is clean and that the level has gone down. An adult horse often drinks around 5 to 10 gallons a day, and more in hot weather or hard work. Learn how much your own horse usually drinks.

**Manure.** Look at the amount, shape and wetness. Healthy manure usually forms balls that break apart. Watch for:

- Much less manure than usual, or none.
- Very dry, hard balls.
- Watery diarrhea.

Less manure, together with not eating, pawing, rolling or looking at the belly, can be signs of colic. Colic can be serious. Call your vet right away if you see these signs.$b$),
('a1e40000-0000-4000-8200-000000000033', 'a1e40000-0000-4000-8000-000000000003', 3, 'eyes-nose-and-attitude', 'Eyes, nose and attitude', 3, $b$Next, look at the head and how the horse is acting.

- **Eyes:** should be clear and open. Watch for squinting, swelling, cloudiness or a lot of tearing. Eye problems can get worse fast, so call your vet if you see these.
- **Nose:** a small amount of clear discharge can be normal. Thick yellow or green discharge, a cough, or swelling under the jaw can mean infection.
- **Coat and skin:** look for cuts, bumps, bite marks, or patches of hair loss.
- **Attitude:** is the horse bright and interested, or dull and standing apart? A change in attitude is often the first sign that something is wrong.

If a horse has a fever, cough or nose discharge, keep it away from other horses until your vet says it is safe. Some infections spread easily between horses.$b$),
('a1e40000-0000-4000-8200-000000000034', 'a1e40000-0000-4000-8000-000000000003', 4, 'legs-and-feet', 'Legs and feet', 4, $b$Run your hand down each leg from the knee or hock to the hoof. Compare the left and right legs.

Feel for:

- **Heat** that wasn't there yesterday.
- **Swelling or puffiness**, especially around tendons and joints.
- **Cuts or scrapes**, which are easy to miss under mud.

Then pick up each foot and clean it out with a hoof pick, working from heel to toe. Look for:

- Stones or nails stuck in the sole.
- A bad smell or black, crumbly tissue in the grooves of the frog, which can be thrush.
- Loose or shifted shoes and cracks in the hoof wall.

You can also feel the **digital pulse** at the back of the fetlock. On a normal day it is faint. A strong, pounding pulse can mean pain in the foot, such as an abscess or laminitis. Ask your vet or farrier to show you where to feel it.

If the horse is lame (moving unevenly or limping), don't ride it. Call your vet.$b$),
('a1e40000-0000-4000-8200-000000000035', 'a1e40000-0000-4000-8000-000000000003', 5, 'vital-signs-learn-your-horses-normal', 'Vital signs: learn your horse''s normal', 5, $b$Vital signs are temperature, pulse and breathing rate. People often call them TPR. Learn your horse's normal numbers when it is calm and healthy, so you have something to compare with.

Rough ranges often given for a resting adult horse:

- **Temperature:** about 99 to 101 °F (37.2 to 38.3 °C), taken with a thermometer in the rectum.
- **Pulse:** about 28 to 44 beats a minute. Feel it under the jaw or listen with a stethoscope behind the left elbow.
- **Breathing:** about 10 to 24 breaths a minute. Watch the flank go in and out; one in-and-out is one breath.

Foals, very old horses, and horses that just worked or are hot or excited can be different. Your vet can tell you what is normal for your horse.

Write the numbers down with the date. If your horse seems sick, take its vital signs before you call the vet. The numbers help your vet decide how urgent it is.$b$),
('a1e40000-0000-4000-8200-000000000036', 'a1e40000-0000-4000-8000-000000000003', 6, 'when-to-call-the-vet', 'When to call the vet', 3, $b$When in doubt, call. Vets would rather hear from you early than too late.

Call your vet right away for:

- Signs of colic: pawing, rolling, looking at the belly, sweating, not eating, little or no manure.
- Sudden lameness or not wanting to put weight on a leg.
- A deep cut, a cut near a joint, or bleeding that won't stop.
- Eye injuries or a swollen, squinting eye.
- Trouble breathing, or food and saliva coming out of the nose (possible choke).
- A high temperature, or a horse that is very dull or won't get up.

While you wait, keep the horse somewhere safe and quiet, write down what you saw and when, and take vital signs if you can do it safely. Don't give any medicine unless your vet tells you to.

Save your vet's phone number in your phone and on the barn wall. HorseGPT can store your vet and farrier on your horse's record.$b$),

-- Trailer loading and hauling safety
('a1e40000-0000-4000-8200-000000000041', 'a1e40000-0000-4000-8000-000000000004', 1, 'before-you-load-trailer-check', 'Before you load: trailer check', 4, $b$Check the trailer and truck before every trip, even a short one.

- **Hitch:** the trailer is latched onto the ball or gooseneck and locked. Safety chains are attached (crossed under the tongue on a bumper-pull trailer).
- **Breakaway brake:** the cable is connected to the truck and the battery is charged.
- **Lights:** brake lights, turn signals and running lights all work.
- **Tires:** both truck and trailer tires have the right pressure and good tread. Carry a spare and a jack that fit the trailer.
- **Floor:** check under the mats now and then for soft or rotten boards or rust.
- **Inside:** no wasp nests, loose bolts or sharp edges. Hay net tied high enough that a horse can't get a leg in it.

Pack a kit with water, a bucket, a first-aid kit, a flashlight, extra halter and lead rope, and your horse's papers such as a current Coggins test and health certificate if you cross state lines.$b$),
('a1e40000-0000-4000-8200-000000000042', 'a1e40000-0000-4000-8000-000000000004', 2, 'teaching-a-calm-load', 'Teaching a calm load', 5, $b$Loading goes best when you teach it at home, with lots of time, before you ever need to go somewhere.

- **Groundwork first.** The horse should lead forward, stop and back up when asked, and move away from light pressure.
- **Make the trailer easy.** Park it on level ground, open it up so it is bright inside, and make sure it won't move.
- **Small steps.** Reward the horse for each try: sniffing the floor, one foot in, two feet in. Release pressure and let it rest when it tries.
- **Stay safe.** Never stand directly behind the horse, and never wrap the lead rope around your hand. Wear gloves and boots.
- **End on a good note.** Stop the session after a good try, even if the horse isn't all the way in yet.

Horses that load in a panic often had a bad trip before. If your horse is scared or dangerous to load, get help from an experienced trainer.$b$),
('a1e40000-0000-4000-8200-000000000043', 'a1e40000-0000-4000-8000-000000000004', 3, 'tying-dividers-and-doors', 'Tying, dividers and doors', 4, $b$The order you do things in the trailer matters.

**Loading (straight-load trailer):**

1. Lead the horse in.
2. Close the butt bar or rear door behind the horse first.
3. Then tie the head.

**Unloading:**

1. Untie the head first.
2. Then open the butt bar or door.

If a horse is tied and the back is open, it may pull back, find nothing behind it, panic and get hurt. Doing it in this order prevents that.

Tie with a quick-release knot or a breakaway tie, at about the height of the horse's withers, long enough that it can balance but not turn around or get its head under the divider.

In slant-load trailers, close the divider before tying, and untie before opening the divider. Always know where you will step if the horse moves suddenly.$b$),
('a1e40000-0000-4000-8200-000000000044', 'a1e40000-0000-4000-8000-000000000004', 4, 'on-the-road', 'On the road', 4, $b$Horses balance the whole trip, so drive as if you have a full glass of water on the dash.

- **Start and stop slowly.** Brake early and gently.
- **Take turns wide and slow.** The trailer cuts the corner more than the truck.
- **Leave extra space** to the vehicle in front. A loaded trailer needs much more distance to stop.
- **Watch the weather.** Horses get hot fast in a closed trailer. Open vents for airflow, but don't let horses hang their heads out of windows at speed.
- **Check on the horses** at every stop. Look for sweating, a shifted blanket, or a horse that is down or stuck.

Know your truck's towing limits and don't go over them. Your truck's manual lists the towing and hitch weights.

If you are a young rider, the adult driving is in charge. Remind them about the trailer check and make sure someone has the horse's papers.$b$),
('a1e40000-0000-4000-8200-000000000045', 'a1e40000-0000-4000-8000-000000000004', 5, 'long-hauls-and-arriving', 'Long hauls and arriving', 4, $b$Long trips are tiring for horses. Plan them like you would plan your own.

- **Stop every few hours** to check on the horses and offer water. Many horses drink less on the road, so offer water often.
- **Keep hay in front of them** to keep the gut moving, unless your vet says otherwise.
- **Don't unload on the side of the road** except in an emergency. A loose horse near traffic is very dangerous.
- **Plan overnight stops** at barns or fairgrounds that take travelling horses.

When you arrive:

- Let the horse walk and stretch.
- Check its legs and temperature. A fever after a long haul can be a sign of shipping fever, a lung infection. Call a vet if your horse has a fever, cough or is dull after a trip.
- Keep it away from strange horses' water buckets to lower the risk of picking up an infection.

HorseGPT can keep your haul plans and stops on the calendar so the whole team knows where you are.$b$),

-- Feeding basics
('a1e40000-0000-4000-8200-000000000051', 'a1e40000-0000-4000-8000-000000000005', 1, 'forage-first', 'Forage first', 4, $b$Horses are built to eat plants slowly for most of the day. Their stomach is small and their gut works best when food keeps moving through.

**Forage** means hay and pasture. It should be most of what a horse eats. A common rule of thumb is that horses eat roughly 1.5 to 2.5 percent of their body weight in feed each day, and most of that should be forage. Ask your vet or an equine nutritionist what is right for your horse.

Tips:

- Feed hay at least two or three times a day, or use a slow feeder so the horse can eat for longer.
- Look at your hay. Good hay smells sweet and has no mold, dust or weeds. Don't feed moldy hay.
- Weigh hay with a hanging scale once or twice so you know what a flake really weighs. Flakes vary a lot.
- Introduce lush spring pasture slowly. Too much rich grass too fast can cause colic or laminitis in some horses.$b$),
('a1e40000-0000-4000-8200-000000000052', 'a1e40000-0000-4000-8000-000000000005', 2, 'water-and-salt', 'Water and salt', 3, $b$Water is the most important nutrient. A horse needs clean, fresh water all the time.

- Clean buckets and troughs often. Algae, dead bugs and old feed make water less appealing.
- In winter, keep water from freezing. Horses often drink less when water is very cold, which raises the risk of impaction colic.
- In summer, and after hard work, horses can drink much more than usual.

**Salt** helps horses want to drink and replaces what they lose in sweat. Most horses should have a plain salt block or loose salt available. Horses that sweat a lot in hot weather or hard work may need more; ask your vet before adding electrolytes.

A simple check for drinking: note the water level at the same time each day. A sudden drop in how much your horse drinks is worth paying attention to.$b$),
('a1e40000-0000-4000-8200-000000000053', 'a1e40000-0000-4000-8000-000000000005', 3, 'grain-and-concentrates', 'Grain and concentrates', 4, $b$**Concentrates** are feeds like grain, pellets and textured feeds. They pack more energy into a small amount. Many horses that are in light work and on good hay don't need much, if any.

When a horse does get concentrates:

- **Feed by weight, not by scoop.** A scoop of one feed can weigh very different from a scoop of another. Weigh it once.
- **Split it into small meals.** Large grain meals can upset the gut.
- **Follow the label.** Commercial feeds list how much to feed for the horse's weight and work. Too little may not give the vitamins and minerals the feed is designed to supply.
- **Store feed safely.** Keep grain in a closed bin a horse can't get into. A horse that breaks in and eats a lot of grain is an emergency; call your vet right away.

A **ration balancer** is a small-serving feed that adds vitamins, minerals and protein without many calories. It can suit easy keepers. Ask your vet or nutritionist.$b$),
('a1e40000-0000-4000-8200-000000000054', 'a1e40000-0000-4000-8000-000000000005', 4, 'making-feed-changes', 'Making feed changes', 3, $b$The bacteria in a horse's gut need time to adjust to a new feed. Sudden changes can cause colic or diarrhea.

- **Change slowly**, usually over 7 to 10 days or longer. Mix a little of the new feed or hay with the old, and increase the new each day.
- **New hay counts too.** A new load of hay, even of the same type, can be different. Mix old and new for several days.
- **Keep a routine.** Horses do best with meals at about the same times each day.
- **Change one thing at a time** so you can tell what caused a change in your horse.

Write down each change with the date in your horse's feed plan. If your horse goes off its feed or has loose manure after a change, go back to the old feed and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000055', 'a1e40000-0000-4000-8000-000000000005', 5, 'reading-body-condition', 'Reading body condition', 4, $b$**Body condition score** is a way to rate how much fat a horse carries. A widely used scale runs from 1 (very thin) to 9 (very fat). A score of about 5 is moderate: you can feel the ribs easily but not see them, and the back is flat.

Places to look and feel:

- **Ribs:** can you feel them with light pressure? Can you see them?
- **Behind the shoulder:** is there a fat pad?
- **Along the neck and crest:** is it hard and thick?
- **Tailhead and back:** is there a crease down the back, or bones sticking up?

Check every few weeks and write the score down. Winter coats can hide weight loss, so use your hands, not just your eyes. A weight tape is useful for tracking changes over time.

A horse that loses or gains weight without a reason should see the vet. Teeth, worms, pain and other health problems can all change weight.$b$),

-- Show day prep
('a1e40000-0000-4000-8200-000000000061', 'a1e40000-0000-4000-8000-000000000006', 1, 'the-week-before', 'The week before', 4, $b$Good shows start before you load the trailer.

- **Read the show bill or premium book.** Check the class list, times, entry deadlines and rules about dress and tack.
- **Enter on time** and keep the confirmation.
- **Paperwork:** make sure your horse has a current negative Coggins test and, if you cross state lines, a health certificate. Some shows need proof of vaccines. Bring your association membership cards.
- **Ride like normal.** Don't try to teach a big new skill the week of a show. Keep your horse fit and relaxed.
- **Bathe and clip** a day or two before, not the morning of, so the coat settles.
- **Plan the day:** what time you need to leave, where you'll park, and who is helping.

Put the show and every deadline on your HorseGPT calendar so the whole team gets reminders.$b$),
('a1e40000-0000-4000-8200-000000000062', 'a1e40000-0000-4000-8000-000000000006', 2, 'packing-list', 'Packing list', 3, $b$Pack the night before and check it off as you load.

**For the horse:** halter and lead rope (and a spare), saddle and pad, bridle, boots, hay, feed already weighed out, water buckets and water from home if your horse is picky, grooming kit, fly spray, a cooler or blanket for the weather, and a basic first-aid kit.

**For you:** show clothes, boots, helmet (and use it), gloves, number holder or pins, rain gear, sunscreen, snacks and water.

**Paperwork:** Coggins test, health certificate if needed, membership cards, entry confirmations, and your vet's phone number.

**Tools:** pitchfork and muck bucket if you have a stall, a hammer, zip ties, duct tape and a flashlight.

Keep a printed or saved copy of this list and add anything you forgot last time.$b$),
('a1e40000-0000-4000-8200-000000000063', 'a1e40000-0000-4000-8000-000000000006', 3, 'arriving-and-checking-in', 'Arriving and checking in', 3, $b$Get there early enough that nobody has to rush.

- **Park with room** to open the trailer and tie safely, away from traffic.
- **Unload calmly** and let your horse look around. Walk it around the grounds so it sees the new sights before you ride.
- **Check in at the show office:** confirm your entries, get your number, and ask about any schedule changes.
- **Find the important places:** warm-up arena, show arena, the in-gate, the bathroom and water.
- **Watch the order of go** or the posted schedule so you know when to start getting ready.

If anything is confusing, ask the show office. They answer the same questions all day and are usually glad to help.$b$),
('a1e40000-0000-4000-8200-000000000064', 'a1e40000-0000-4000-8000-000000000006', 4, 'warm-up-ring-manners', 'Warm-up ring manners', 4, $b$Warm-up arenas can be busy. A few shared rules keep everyone safe.

- **Pass left shoulder to left shoulder** when riding toward someone, unless the arena posts a different rule.
- **Slower horses stay toward the rail**, faster ones toward the inside, or as the arena posts.
- **Call out** when you need room, such as "rail" or "inside", and look before you turn or stop.
- **Leave a horse length** between you and the horse in front. A horse with a red ribbon in its tail may kick.
- **Don't stop in the middle of a path** to chat. Pull into the center or out of the way.
- **Follow the show staff.** Their instructions come first.

Be kind. Everyone in the warm-up is nervous about their own ride, including the riders who look calm.$b$),
('a1e40000-0000-4000-8200-000000000065', 'a1e40000-0000-4000-8000-000000000006', 5, 'after-your-class', 'After your class', 3, $b$However your run or class went, your horse comes first.

- **Cool down:** walk until breathing is normal. In hot weather, sponge or hose with water and keep walking.
- **Offer water and hay.**
- **Check legs and feet** for heat, swelling or cuts.
- **Untack and look** for rubs from the saddle or boots.

Then take care of the records:

- **Write down how it went:** what worked, what to practise, and your time or score.
- **Check results** when they are posted, and report any mistake to the show office quickly.
- **Add the result to HorseGPT** so it shows on your horse's record with the source.

Thank the show staff and volunteers. Shows run because people give their time.$b$)
on conflict do nothing;

insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000001', 'a1e40000-0000-4000-8000-000000000001', 'course', 'Quiz: Barrel racing basics', 'Five questions about the pattern, rating and caring for a barrel horse.'),
('a1e40000-0000-4000-8100-000000000002', 'a1e40000-0000-4000-8000-000000000002', 'course', 'Quiz: Reading a pedigree', 'Five questions about sires, dams and what papers tell you.'),
('a1e40000-0000-4000-8100-000000000003', 'a1e40000-0000-4000-8000-000000000003', 'course', 'Quiz: Daily health check', 'Five questions about checking your horse every day.'),
('a1e40000-0000-4000-8100-000000000004', 'a1e40000-0000-4000-8000-000000000004', 'course', 'Quiz: Trailer loading and hauling safety', 'Five questions about safe loading and hauling.'),
('a1e40000-0000-4000-8100-000000000005', 'a1e40000-0000-4000-8000-000000000005', 'course', 'Quiz: Feeding basics', 'Five questions about forage, water and feed changes.'),
('a1e40000-0000-4000-8100-000000000006', 'a1e40000-0000-4000-8000-000000000006', 'course', 'Quiz: Show day prep', 'Five questions about getting ready for a show.')
on conflict do nothing;
insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000007', null, 'glossary', 'Horse words quiz', 'Eight questions about common horse words from the glossary.')
on conflict do nothing;

insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation) values
('a1e40000-0000-4000-8100-000000000001', 1, $q$How many barrels are in the standard barrel racing pattern?$q$, array['Two', 'Three', 'Four', 'Five'], 1, $q$The cloverleaf pattern uses three barrels set in a triangle.$q$),
('a1e40000-0000-4000-8100-000000000001', 2, $q$If you go to the right barrel first, which way do you turn at the second and third barrels?$q$, array['Right, then right', 'Left, then right', 'Left, then left', 'Right, then left'], 2, $q$Right barrel first means a right turn, then left at the second and left at the third.$q$),
('a1e40000-0000-4000-8100-000000000001', 3, $q$What does it mean when a horse "rates" before a barrel?$q$, array['It speeds up', 'It gathers itself and shortens its stride to turn', 'It stops and backs up', 'It changes leads in a straight line'], 1, $q$Rating means the horse gathers and shortens its stride just enough to turn.$q$),
('a1e40000-0000-4000-8100-000000000001', 4, $q$What is the "pocket"?$q$, array['A saddle bag', 'The space left between the horse and the barrel at the start of the turn', 'The gate into the arena', 'The penalty for a knocked barrel'], 1, $q$The pocket is the room you leave so the horse can bend around the barrel.$q$),
('a1e40000-0000-4000-8100-000000000001', 5, $q$Your barrel horse suddenly starts refusing turns. What is a good first step?$q$, array['Run it harder', 'Ask your vet to check for pain', 'Switch to a bigger bit', 'Stop feeding hay'], 1, $q$A change in performance can be pain. Have your vet check before you push harder.$q$),

('a1e40000-0000-4000-8100-000000000002', 1, $q$On a pedigree drawn sideways, where is the sire usually shown?$q$, array['On the top branch', 'On the bottom branch', 'In the middle', 'It is not shown'], 0, $q$The sire's family is the top half; the dam's family is the bottom half.$q$),
('a1e40000-0000-4000-8100-000000000002', 2, $q$What is a damsire?$q$, array['The dam''s mother', 'The father of the dam', 'A stallion''s first foal', 'A mare that has had many foals'], 1, $q$The damsire (broodmare sire) is the father of the horse's dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 3, $q$"By Sample Stallion, out of Sample Mare" means...$q$, array['Sample Mare is the sire', 'Sample Stallion is the sire and Sample Mare is the dam', 'Both are grandparents', 'The horse was sold by Sample Stallion''s owner'], 1, $q$"By" names the sire; "out of" names the dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 4, $q$What does linebreeding mean?$q$, array['Breeding only gray horses', 'The same ancestor appears more than once in the pedigree', 'Registering a horse twice', 'Breeding two horses of different breeds'], 1, $q$Linebreeding repeats an ancestor, usually a few generations back.$q$),
('a1e40000-0000-4000-8100-000000000002', 5, $q$Which of these can a pedigree NOT tell you?$q$, array['Who the sire is', 'Who the damsire is', 'Whether the horse is sound today', 'Which ancestors appear twice'], 2, $q$A pedigree shows family, not the horse's health, training or soundness today.$q$),

('a1e40000-0000-4000-8100-000000000003', 1, $q$What is the most useful thing to learn for daily health checks?$q$, array['What is normal for your horse', 'The horse''s registration number', 'The price of feed', 'The show schedule'], 0, $q$Knowing your horse's normal makes changes easy to spot.$q$),
('a1e40000-0000-4000-8100-000000000003', 2, $q$Which group of signs can point to colic?$q$, array['Shiny coat and good appetite', 'Pawing, rolling, looking at the belly, and little manure', 'Clear eyes and normal manure', 'Eating faster than usual'], 1, $q$These are common colic signs. Call your vet right away.$q$),
('a1e40000-0000-4000-8100-000000000003', 3, $q$What does TPR stand for?$q$, array['Trot, pace, run', 'Temperature, pulse and respiration', 'Tack, pad and reins', 'Time per run'], 1, $q$TPR means the three basic vital signs: temperature, pulse and breathing (respiration).$q$),
('a1e40000-0000-4000-8100-000000000003', 4, $q$A strong, pounding digital pulse at the back of the fetlock can mean...$q$, array['The horse is happy', 'Pain in the foot, such as an abscess or laminitis', 'The horse needs more grain', 'Nothing at all'], 1, $q$A bounding digital pulse can be a sign of foot pain. Call your vet.$q$),
('a1e40000-0000-4000-8100-000000000003', 5, $q$Your horse has a fever and a runny nose. What should you do?$q$, array['Ride it to warm it up', 'Keep it away from other horses and call your vet', 'Give it any medicine you have', 'Wait a week and see'], 1, $q$Separate a sick horse to protect others, and call your vet. Don't give medicine unless your vet says to.$q$),

('a1e40000-0000-4000-8100-000000000004', 1, $q$In a straight-load trailer, what do you do first after the horse walks in?$q$, array['Tie the head', 'Close the butt bar or rear door', 'Start driving', 'Take off the halter'], 1, $q$Close the back first, then tie. That way a horse can't pull back out of an open trailer while tied.$q$),
('a1e40000-0000-4000-8100-000000000004', 2, $q$When unloading, what do you do first?$q$, array['Open the rear door', 'Untie the head', 'Lower the ramp', 'Remove the hay net'], 1, $q$Untie first, then open the back.$q$),
('a1e40000-0000-4000-8100-000000000004', 3, $q$What is the breakaway brake for?$q$, array['It stops the trailer if it comes loose from the truck', 'It makes the horn louder', 'It opens the doors', 'It locks the tack room'], 0, $q$If the trailer separates, the cable pulls and the breakaway brake stops the trailer.$q$),
('a1e40000-0000-4000-8100-000000000004', 4, $q$Which is the safest way to drive with horses?$q$, array['Brake hard at the last moment', 'Take corners fast to save time', 'Start, stop and turn slowly and leave extra space', 'Let horses hang their heads out of the windows'], 2, $q$Horses balance the whole trip. Smooth driving keeps them safe.$q$),
('a1e40000-0000-4000-8100-000000000004', 5, $q$Your horse has a fever after a long haul. What could it be?$q$, array['Normal after any trip; ignore it', 'Possibly shipping fever, so call a vet', 'A sign it needs more grain', 'A sign the trailer is too big'], 1, $q$A fever after hauling can be shipping fever, a lung infection. Call a vet.$q$),

('a1e40000-0000-4000-8100-000000000005', 1, $q$What should make up most of a horse's diet?$q$, array['Grain', 'Treats', 'Forage such as hay and pasture', 'Supplements'], 2, $q$Horses are built to eat forage for much of the day.$q$),
('a1e40000-0000-4000-8100-000000000005', 2, $q$How long should a feed change usually take?$q$, array['One meal', 'One day', 'About 7 to 10 days or longer', 'It doesn''t matter'], 2, $q$Change slowly so the gut can adjust.$q$),
('a1e40000-0000-4000-8100-000000000005', 3, $q$Why should you weigh feed instead of measuring by scoop?$q$, array['Scoops of different feeds can weigh very different amounts', 'Scales are required by law', 'Horses prefer weighed feed', 'Scoops are unsafe'], 0, $q$Feeding by weight is more accurate.$q$),
('a1e40000-0000-4000-8100-000000000005', 4, $q$On the common 1 to 9 body condition scale, about what score is moderate?$q$, array['1', '3', '5', '9'], 2, $q$Around 5 is moderate: ribs easy to feel but not seen.$q$),
('a1e40000-0000-4000-8100-000000000005', 5, $q$A horse broke into the feed room and ate a lot of grain. What do you do?$q$, array['Nothing, it will be fine', 'Call your vet right away', 'Give it extra grain tomorrow', 'Ride it hard to burn it off'], 1, $q$Eating a lot of grain at once is an emergency. Call your vet.$q$),

('a1e40000-0000-4000-8100-000000000006', 1, $q$Which paper do many shows and states ask for to show a horse tested negative for equine infectious anemia?$q$, array['A Coggins test', 'A bill of sale', 'A feed tag', 'A farrier receipt'], 0, $q$A Coggins test checks for equine infectious anemia (EIA).$q$),
('a1e40000-0000-4000-8100-000000000006', 2, $q$When is a good time to bathe and clip before a show?$q$, array['The morning of the show', 'A day or two before', 'A month before', 'Never'], 1, $q$A day or two before lets the coat settle.$q$),
('a1e40000-0000-4000-8100-000000000006', 3, $q$In a busy warm-up arena, riders coming toward each other usually pass...$q$, array['Right shoulder to right shoulder', 'Left shoulder to left shoulder', 'Nose to nose', 'However they like'], 1, $q$Left to left is the usual rule unless the arena posts a different one.$q$),
('a1e40000-0000-4000-8100-000000000006', 4, $q$What does a red ribbon in a horse's tail often warn?$q$, array['The horse is for sale', 'The horse may kick', 'The horse won its class', 'The horse is young'], 1, $q$A red ribbon in the tail is a common warning that the horse may kick. Give it room.$q$),
('a1e40000-0000-4000-8100-000000000006', 5, $q$What comes first after your class?$q$, array['Checking social media', 'Cooling down your horse and offering water', 'Loading the trailer right away', 'Entering another class'], 1, $q$Your horse comes first: cool down, water and a leg check.$q$),

('a1e40000-0000-4000-8100-000000000007', 1, $q$What is a horse's dam?$q$, array['Its father', 'Its mother', 'Its trainer', 'Its stall'], 1, $q$The dam is the mother; the sire is the father.$q$),
('a1e40000-0000-4000-8100-000000000007', 2, $q$How tall is one "hand"?$q$, array['2 inches', '4 inches', '6 inches', '12 inches'], 1, $q$One hand is four inches, measured at the withers.$q$),
('a1e40000-0000-4000-8100-000000000007', 3, $q$Which color is a brown body with a black mane, tail and lower legs?$q$, array['Chestnut', 'Palomino', 'Bay', 'Gray'], 2, $q$Bay horses have a brown body with black points.$q$),
('a1e40000-0000-4000-8100-000000000007', 4, $q$What is a gelding?$q$, array['A young female horse', 'A castrated male horse', 'A horse under one year', 'A breeding stallion'], 1, $q$A gelding is a castrated male horse.$q$),
('a1e40000-0000-4000-8100-000000000007', 5, $q$In reining, what is a spin?$q$, array['A fast circle around the arena', 'A turn in place around a nearly still hind foot', 'A jump over a pole', 'A sliding stop'], 1, $q$In a spin the horse turns around its inside hind (pivot) foot.$q$),
('a1e40000-0000-4000-8100-000000000007', 6, $q$What is the "near side" of a horse?$q$, array['Its left side', 'Its right side', 'Its front', 'Its back'], 0, $q$The near side is the horse's left; the off side is its right.$q$),
('a1e40000-0000-4000-8100-000000000007', 7, $q$What is a furlong?$q$, array['A type of saddle', 'An eighth of a mile', 'A young horse', 'A jumping fault'], 1, $q$A furlong is an eighth of a mile, about 201 meters.$q$),
('a1e40000-0000-4000-8100-000000000007', 8, $q$What is the frog?$q$, array['A V-shaped pad on the bottom of the hoof', 'A kind of bit', 'A dressage movement', 'A rodeo event'], 0, $q$The frog is the V-shaped, rubbery part of the sole.$q$)
on conflict do nothing;

-- Starter patterns: our own written steps, with links to the official organizations (never their text).
insert into horsegpt.learn_patterns (id, title, discipline, organization, official_url, steps, notes, status, published_at) values
('a1e40000-0000-4000-8300-000000000001', 'Cloverleaf barrel pattern (right barrel first)', 'barrel', 'NBHA', 'https://www.nbha.com/',
 array[
  'Walk in and line up straight for the first barrel, the one on your right.',
  'Cross the timer line and ride toward a spot a little to the left of the right barrel, leaving room for the pocket.',
  'Sit down and ask your horse to rate as you reach the barrel.',
  'Turn right around the first barrel in one smooth circle.',
  'Look across to the second barrel and ride straight to it.',
  'Turn left around the second barrel.',
  'Look up the arena and ride to the third barrel at the far end.',
  'Turn left around the third barrel.',
  'Ride straight home down the middle and back across the timer line.'],
 'The left-first pattern is the mirror image: left, then right, then right. Barrel placement and rules are set by each association; check its rulebook.',
 'published', now()),
('a1e40000-0000-4000-8300-000000000002', 'Figure-eight warm-up', 'other', null, null,
 array[
  'Pick two cones or markers about 20 to 30 strides apart.',
  'Walk a circle to the left around the first marker.',
  'Straighten for a few strides as you cross the middle.',
  'Change bend and walk a circle to the right around the second marker.',
  'Repeat at the walk until both circles are round and the same size.',
  'Move up to a trot and keep the same shape.',
  'At the lope, ask for a simple or flying lead change in the middle, only if your horse already knows how.',
  'Finish with a walk on a loose rein.'],
 'A HorseGPT warm-up exercise to help your horse bend both ways. Not an official pattern.',
 'published', now())
on conflict do nothing;

-- Horse words glossary: 242 words in our own words. source_url only where it is an organization's own home page.
insert into horsegpt.glossary_terms (term, meaning, topic, source_url) values
($g$Cloverleaf pattern$g$, $g$The three-barrel pattern used in barrel racing. Horse and rider circle each barrel once, making a shape like a three-leaf clover, then run home.$g$, 'barrel', $g$https://www.nbha.com/$g$),
($g$Pocket$g$, $g$The room a rider leaves between the horse and the barrel at the start of a turn, so the horse can bend around it without hitting it.$g$, 'barrel', null),
($g$Rate$g$, $g$When a horse gathers itself and shortens its stride before a turn instead of running past the barrel.$g$, 'barrel', null),
($g$Alley$g$, $g$The lane or gate area a horse runs through to enter the arena. Some horses get nervous or stall there.$g$, 'barrel', null),
($g$Timer line$g$, $g$The line, usually marked by electric-eye timers, where the clock starts and stops a timed run.$g$, 'barrel', null),
($g$Electric eye$g$, $g$A light-beam timer. When the horse breaks the beam at the timer line, the clock starts or stops.$g$, 'barrel', null),
($g$Knocked barrel$g$, $g$A barrel tipped over during a run. Under most barrel racing rules it adds a penalty, often five seconds.$g$, 'barrel', null),
($g$Broken pattern$g$, $g$Going off the set pattern, such as circling a barrel the wrong way. It usually means no time for that run.$g$, 'barrel', null),
($g$No time (NT)$g$, $g$A run that gets no time, usually because the pattern was broken or a rule was not followed.$g$, 'barrel', null),
($g$Divisions (1D, 2D, 3D, 4D)$g$, $g$A way to split one class into groups by time so more riders can place. 1D is the fastest group; each next group starts a set amount slower, often half a second.$g$, 'barrel', null),
($g$Exhibition run$g$, $g$A practice run in the show arena outside the timed competition, often offered before or after the race.$g$, 'barrel', null),
($g$Run home$g$, $g$The straight sprint from the last barrel back across the timer line.$g$, 'barrel', null),
($g$Drag$g$, $g$Smoothing the arena ground with a tractor and harrow between groups of runs, so the footing stays even and safe.$g$, 'barrel', null),
($g$Pole bending$g$, $g$A timed event where horse and rider weave in and out of a line of six poles and back again.$g$, 'barrel', null),
($g$Sidepot$g$, $g$An optional extra entry inside a class, paid and placed separately from the main class.$g$, 'barrel', null),
($g$Barrel horse$g$, $g$A horse trained and used for barrel racing, usually quick, handy and able to turn tight at speed.$g$, 'barrel', null),
($g$Header$g$, $g$In team roping, the roper who catches the steer's horns or head first and turns it.$g$, 'roping', null),
($g$Heeler$g$, $g$In team roping, the roper who catches the steer's hind feet after the header turns it.$g$, 'roping', null),
($g$Dally$g$, $g$Wrapping the rope around the saddle horn after a catch, instead of tying it on. Keep thumbs out of the way.$g$, 'roping', null),
($g$Tied on (hard and fast)$g$, $g$Roping with the rope tied to the saddle horn ahead of time, as in tie-down roping.$g$, 'roping', null),
($g$Tie-down roping$g$, $g$A timed event where the roper catches a calf, gets off, and ties three of its legs together.$g$, 'roping', null),
($g$Breakaway roping$g$, $g$A timed event where the rope is fastened to the horn with string. The clock stops when the calf pulls the rope free.$g$, 'roping', null),
($g$Barrier$g$, $g$A rope across the front of the roping box that gives the animal a head start. Breaking it early adds a penalty.$g$, 'roping', null),
($g$Roping box$g$, $g$The pen at the end of the chute where the roper's horse stands and waits before the run.$g$, 'roping', null),
($g$Chute$g$, $g$A narrow pen that holds cattle or other animals until they are let out for a run or ride.$g$, 'roping', null),
($g$Loop$g$, $g$The open circle of rope a roper swings and throws.$g$, 'roping', null),
($g$Piggin string$g$, $g$A short, thin rope used to tie a calf's legs in tie-down roping.$g$, 'roping', null),
($g$Horn wrap$g$, $g$Padding put around cattle horns to protect them during team roping.$g$, 'roping', null),
($g$Goat tying$g$, $g$A timed event where the rider runs to a staked goat, gets off, flanks it and ties three legs.$g$, 'roping', null),
($g$Steer wrestling$g$, $g$A rodeo event where a rider slides from a running horse onto a steer and brings it to the ground. Also called bulldogging.$g$, 'roping', null),
($g$Hazer$g$, $g$In steer wrestling, the rider on the other side who keeps the steer running straight.$g$, 'roping', null),
($g$Rodeo$g$, $g$A competition with events such as roping, barrel racing, steer wrestling and rough stock riding.$g$, 'roping', null),
($g$Sliding stop$g$, $g$A stop where the horse plants its hind feet and slides while its front legs keep moving.$g$, 'reining', null),
($g$Spin$g$, $g$A turn in place where the horse keeps its inside hind foot nearly still and moves its front end around it.$g$, 'reining', null),
($g$Rollback$g$, $g$A half turn over the hocks right after a stop, then going straight back the way the horse came.$g$, 'reining', null),
($g$Flying lead change$g$, $g$Switching which front and hind legs lead at the lope, in the air, without breaking gait.$g$, 'reining', null),
($g$Rundown$g$, $g$The straight run along the arena that builds speed before a sliding stop.$g$, 'reining', null),
($g$Back up$g$, $g$Moving the horse straight backward for a set distance, smoothly and willingly.$g$, 'reining', null),
($g$Hesitate$g$, $g$A pause where the horse stands quietly, showing it is calm and waiting for the next cue.$g$, 'reining', null),
($g$Slide plates$g$, $g$Wide, smooth hind shoes used on reining horses to help them slide on a stop. A farrier fits them.$g$, 'reining', null),
($g$Pivot foot$g$, $g$The inside hind foot a horse turns around in a spin.$g$, 'reining', null),
($g$Reining pattern$g$, $g$A set order of circles, lead changes, stops, spins and rollbacks. The official patterns are published by the reining association.$g$, 'reining', $g$https://nrha.com/$g$),
($g$Fan the circle$g$, $g$Changing speed within a circle, such as large fast circles and small slow circles, to show control.$g$, 'reining', null),
($g$Cutting$g$, $g$An event where horse and rider separate one cow from a herd and keep it from going back, with the horse doing much of the work.$g$, 'cutting', null),
($g$Herd holder$g$, $g$One of two helpers who keep the herd bunched at the back of the pen during a cutting run.$g$, 'cutting', null),
($g$Turnback rider$g$, $g$One of two helpers who keep the cut cow facing the cutter so it keeps working.$g$, 'cutting', null),
($g$Quit$g$, $g$When the rider signals the horse to stop working a cow, usually after the cow turns away or stops.$g$, 'cutting', null),
($g$Hot quit$g$, $g$Quitting a cow while it is still moving or facing the horse. It costs points.$g$, 'cutting', null),
($g$Deep cut$g$, $g$Riding well into the herd to bring out a cow from the back, which judges often reward.$g$, 'cutting', null),
($g$Working a cow$g$, $g$The horse moving with the cow, matching its moves, to keep it from returning to the herd.$g$, 'cutting', null),
($g$Loss of cattle$g$, $g$Letting the cut cow get back to the herd. It is a big penalty.$g$, 'cutting', null),
($g$Cow sense$g$, $g$A horse's natural feel for reading and moving cattle.$g$, 'cutting', null),
($g$Dressage test$g$, $g$A set ride of movements in a fixed order, scored by judges. Official tests are published by national federations and the FEI; HorseGPT links to them and never copies them.$g$, 'dressage', $g$https://www.usdf.org/$g$),
($g$Arena letters$g$, $g$Letters placed around a dressage arena that mark where movements start and end, such as A, K, E, H, C, M, B and F.$g$, 'dressage', null),
($g$Centerline$g$, $g$The line down the middle of the arena from A to C, where tests usually start and end.$g$, 'dressage', null),
($g$Collection$g$, $g$When a horse shortens its frame and carries more weight on its hindquarters, with shorter, more powerful steps.$g$, 'dressage', null),
($g$Extension$g$, $g$When a horse lengthens its stride and frame as much as it can while keeping the same rhythm.$g$, 'dressage', null),
($g$Half-halt$g$, $g$A quick, nearly invisible signal to rebalance the horse and get its attention before a change.$g$, 'dressage', null),
($g$Leg yield$g$, $g$A movement where the horse moves forward and sideways at the same time, away from the rider's leg.$g$, 'dressage', null),
($g$Shoulder-in$g$, $g$A movement where the horse's shoulders come in off the track while the hind legs stay on it, with a slight bend.$g$, 'dressage', null),
($g$Piaffe$g$, $g$A very collected, rhythmic trot almost in place.$g$, 'dressage', null),
($g$Passage$g$, $g$A very collected, elevated trot with a long moment of suspension between steps.$g$, 'dressage', null),
($g$Pirouette$g$, $g$A turn around the hind legs at the walk or canter, with the hind legs marking a small circle.$g$, 'dressage', null),
($g$Salute$g$, $g$The rider's greeting to the judge at the start and end of a dressage test.$g$, 'dressage', null),
($g$Free walk$g$, $g$A walk on a long or loose rein where the horse stretches its neck forward and down.$g$, 'dressage', null),
($g$On the bit$g$, $g$When a horse moves forward from behind and accepts a steady, soft contact on the reins.$g$, 'dressage', null),
($g$Collective marks$g$, $g$Overall scores at the end of a test for things like gaits, impulsion, submission and the rider.$g$, 'dressage', null),
($g$Impulsion$g$, $g$Energy that comes from the hindquarters and carries the horse forward with springy steps.$g$, 'dressage', null),
($g$Show jumping$g$, $g$Jumping a course of colored fences in an arena. Knockdowns, refusals and going over time cost faults.$g$, 'jumping', $g$https://www.fei.org/$g$),
($g$Hunter class$g$, $g$A class judged on the horse's style, manners and smoothness over fences.$g$, 'jumping', null),
($g$Equitation$g$, $g$A class judged on the rider's position, control and how well they ride the course.$g$, 'jumping', null),
($g$Oxer$g$, $g$A wide jump with two sets of rails, so the horse must jump both high and wide.$g$, 'jumping', null),
($g$Vertical$g$, $g$A jump with rails set straight up and down in one line, with no width.$g$, 'jumping', null),
($g$Combination$g$, $g$Two or three jumps in a row with only one or two strides between them.$g$, 'jumping', null),
($g$Refusal$g$, $g$When a horse stops in front of a jump instead of going over it.$g$, 'jumping', null),
($g$Run-out$g$, $g$When a horse goes around the side of a jump instead of over it.$g$, 'jumping', null),
($g$Jump-off$g$, $g$A shorter, timed round for riders who were tied after the first round.$g$, 'jumping', null),
($g$Faults$g$, $g$Penalty points in show jumping. A rail down usually counts four faults.$g$, 'jumping', null),
($g$Striding$g$, $g$The number of strides a horse takes between two jumps, which riders count when they walk the course.$g$, 'jumping', null),
($g$Cross-country$g$, $g$The eventing phase over solid outdoor jumps such as logs, banks, ditches and water.$g$, 'jumping', null),
($g$Eventing$g$, $g$A sport where the same horse and rider do dressage, cross-country and show jumping.$g$, 'jumping', null),
($g$Course walk$g$, $g$Walking the course on foot before riding it, to learn the route and count strides.$g$, 'jumping', null),
($g$Furlong$g$, $g$An eighth of a mile, about 201 meters. Many race lengths are given in furlongs.$g$, 'racing', null),
($g$Maiden$g$, $g$A horse that has not won a race yet. Maiden races are for these horses.$g$, 'racing', null),
($g$Claiming race$g$, $g$A race where each horse entered can be bought for a set price before the race.$g$, 'racing', null),
($g$Allowance race$g$, $g$A race with entry conditions, such as how many races a horse has won, set by the racing office.$g$, 'racing', null),
($g$Stakes race$g$, $g$A higher-level race, usually with a bigger purse and nomination or entry fees paid by owners.$g$, 'racing', null),
($g$Post position$g$, $g$The stall in the starting gate a horse starts from, usually drawn by lot.$g$, 'racing', null),
($g$Starting gate$g$, $g$A row of stalls with front doors that all open at once to start a race.$g$, 'racing', null),
($g$Silks$g$, $g$The colored shirt and cap a jockey wears, showing the owner's colors.$g$, 'racing', null),
($g$Jockey$g$, $g$The rider in a horse race.$g$, 'racing', null),
($g$Breeze$g$, $g$A fast, timed workout run without urging, often recorded and listed.$g$, 'racing', null),
($g$Handicap race$g$, $g$A race where horses carry different weights to try to even out their chances.$g$, 'racing', null),
($g$Thoroughbred$g$, $g$A breed known for speed over longer distances, used mostly for racing and also for jumping and eventing.$g$, 'racing', null),
($g$Quarter Horse racing$g$, $g$Short, straight sprint races, measured in yards, run by Quarter Horses.$g$, 'racing', null),
($g$Sire$g$, $g$A horse's father.$g$, 'breeding', null),
($g$Dam$g$, $g$A horse's mother.$g$, 'breeding', null),
($g$Damsire$g$, $g$The father of a horse's dam. Also called the broodmare sire.$g$, 'breeding', null),
($g$Broodmare$g$, $g$A mare kept for breeding.$g$, 'breeding', null),
($g$Stallion$g$, $g$A male horse that has not been castrated and can be used for breeding.$g$, 'breeding', null),
($g$Gelding$g$, $g$A castrated male horse. Geldings are often calmer and easier to keep with other horses.$g$, 'breeding', null),
($g$Mare$g$, $g$An adult female horse, usually four years old or older.$g$, 'breeding', null),
($g$Filly$g$, $g$A young female horse, usually under four years old.$g$, 'breeding', null),
($g$Colt$g$, $g$A young male horse that has not been castrated, usually under four years old.$g$, 'breeding', null),
($g$Foal$g$, $g$A baby horse, up to about one year old.$g$, 'breeding', null),
($g$Weanling$g$, $g$A foal that has been weaned from its mother and is not yet a year old.$g$, 'breeding', null),
($g$Yearling$g$, $g$A horse in its second year, between one and two years old.$g$, 'breeding', null),
($g$Pedigree$g$, $g$A family tree of a horse's ancestors, usually going back three to five generations.$g$, 'breeding', null),
($g$By and out of$g$, $g$"By" names a horse's sire and "out of" names its dam, as in by one stallion, out of one mare.$g$, 'breeding', null),
($g$Linebreeding$g$, $g$Breeding so the same ancestor appears more than once in a pedigree, usually a few generations back.$g$, 'breeding', null),
($g$Inbreeding$g$, $g$Breeding close relatives, so the same ancestor appears very near in the pedigree. It can raise the risk of inherited problems.$g$, 'breeding', null),
($g$Produce record$g$, $g$The list of a mare's foals and what each one did.$g$, 'breeding', null),
($g$Foaling date$g$, $g$The day a foal was born. Many registries add a year to every horse's age on January 1.$g$, 'breeding', null),
($g$Registration papers$g$, $g$The breed registry's record of a horse's registered name, number, parents, color, markings and owner.$g$, 'breeding', null),
($g$Barn name$g$, $g$The short everyday name a horse is called around the barn, different from its registered name.$g$, 'breeding', null),
($g$Artificial insemination (AI)$g$, $g$Breeding a mare with collected semen instead of a live cover.$g$, 'breeding', null),
($g$Live cover$g$, $g$Breeding where the stallion mates with the mare directly.$g$, 'breeding', null),
($g$Embryo transfer$g$, $g$Moving an embryo from a donor mare to a recipient mare who carries and raises the foal.$g$, 'breeding', null),
($g$Gestation$g$, $g$Pregnancy. A mare carries a foal for about eleven months.$g$, 'breeding', null),
($g$Stud fee$g$, $g$The price paid to breed a mare to a stallion.$g$, 'breeding', null),
($g$Futurity$g$, $g$A class for young horses, often three- to five-year-olds, that owners nominate to ahead of time. Used in barrel racing, reining, cutting and more.$g$, 'showing', null),
($g$Derby$g$, $g$A class for horses a little older than futurity age, often up to six or seven, depending on the event.$g$, 'showing', null),
($g$Genetic testing$g$, $g$DNA tests for color genes and for some inherited diseases. Ask your vet which tests matter for your breed.$g$, 'breeding', null),
($g$Colic$g$, $g$Belly pain in a horse. It can be mild or life-threatening. Pawing, rolling, looking at the belly or no manure are signs: call your vet.$g$, 'health', null),
($g$Laminitis$g$, $g$Painful inflammation of the tissue that holds the hoof wall to the bone. Leaning back and heat in the feet are signs. It is an emergency: call your vet.$g$, 'health', null),
($g$Founder$g$, $g$A severe form of laminitis where the bone inside the hoof moves. A horse with founder needs a vet and farrier working together.$g$, 'health', null),
($g$Thrush$g$, $g$An infection in the grooves of the frog that smells bad and looks black and crumbly. Clean feet and dry footing help prevent it.$g$, 'health', null),
($g$Coggins test$g$, $g$A blood test for equine infectious anemia (EIA). Many states and shows require a current negative test to travel or compete.$g$, 'health', $g$https://www.aphis.usda.gov/$g$),
($g$Health certificate$g$, $g$A vet's signed paper, often called a CVI, saying a horse was examined. Usually needed to cross state lines.$g$, 'health', null),
($g$Strangles$g$, $g$A contagious infection that causes fever, nose discharge and swollen glands under the jaw. Keep the horse apart and call your vet.$g$, 'health', null),
($g$Core vaccines$g$, $g$Vaccines vets recommend for most horses, such as tetanus, rabies, West Nile virus, and Eastern and Western equine encephalomyelitis. Ask your vet for your area.$g$, 'health', $g$https://aaep.org/$g$),
($g$Fecal egg count$g$, $g$A test that counts worm eggs in a manure sample, so your vet can plan deworming for that horse.$g$, 'health', null),
($g$TPR$g$, $g$Short for temperature, pulse and respiration, the three basic vital signs. Learn your horse's normal numbers when it is calm.$g$, 'health', null),
($g$Capillary refill$g$, $g$Press a gum until it turns pale and count how long the pink takes to come back. Slow refill can mean a problem; call your vet.$g$, 'health', null),
($g$Gut sounds$g$, $g$Gurgling sounds from the belly. Fewer sounds than usual can be a sign of colic.$g$, 'health', null),
($g$Lameness$g$, $g$Moving unevenly because of pain or injury, often seen as a head bob or a hip hike.$g$, 'health', null),
($g$Hoof abscess$g$, $g$A pocket of infection inside the hoof that can cause sudden, severe lameness. Your vet or farrier can find and drain it.$g$, 'health', null),
($g$Digital pulse$g$, $g$The pulse at the back of the fetlock. A strong, pounding pulse can mean foot pain such as an abscess or laminitis.$g$, 'health', null),
($g$Rain rot$g$, $g$A skin infection that causes crusty scabs and tufts of hair, often after long wet weather.$g$, 'health', null),
($g$Scratches$g$, $g$Sore, scabby skin on the back of the pasterns, often from mud and wet ground. Also called pastern dermatitis.$g$, 'health', null),
($g$Choke$g$, $g$When food gets stuck in the esophagus. Food and saliva may come out of the nose. Call your vet.$g$, 'health', null),
($g$Body condition score$g$, $g$A 1 to 9 scale for how much fat a horse carries. About 5 is moderate: ribs easy to feel but not seen.$g$, 'health', null),
($g$Gastric ulcers$g$, $g$Sores in the stomach lining. They are common in horses in hard training, travel, or with long gaps between meals.$g$, 'health', null),
($g$Tying up$g$, $g$Painful muscle cramping and stiffness during or after exercise. Stop work and call your vet.$g$, 'health', null),
($g$Dental float$g$, $g$Filing down sharp points on a horse's teeth so it can chew comfortably. Done by a vet or equine dentist.$g$, 'health', null),
($g$Farrier$g$, $g$A trained professional who trims hooves and fits shoes.$g$, 'health', null),
($g$Quarantine$g$, $g$Keeping a new or sick horse apart from others for a set time to stop disease spreading.$g$, 'health', null),
($g$Equine asthma$g$, $g$A breathing disease, also called heaves, that makes a horse cough and work hard to breathe, often around dust.$g$, 'health', null),
($g$Soundness$g$, $g$Being free of lameness and able to work comfortably.$g$, 'health', null),
($g$Pre-purchase exam$g$, $g$A vet's exam of a horse before someone buys it, to look for health or soundness problems.$g$, 'health', null),
($g$Bit$g$, $g$The piece in a horse's mouth that connects to the reins.$g$, 'tack', null),
($g$Snaffle bit$g$, $g$A bit with no leverage; the rein pull goes straight to the mouth. A common bit for young horses and lessons.$g$, 'tack', null),
($g$Curb bit$g$, $g$A bit with shanks that adds leverage, used with a curb strap or chain under the chin.$g$, 'tack', null),
($g$Bosal$g$, $g$A braided rawhide noseband used without a bit, part of the traditional hackamore.$g$, 'tack', null),
($g$Hackamore$g$, $g$A bridle without a bit that works on the nose, chin and poll.$g$, 'tack', null),
($g$Headstall$g$, $g$The straps of the bridle that go over the horse's head and hold the bit.$g$, 'tack', null),
($g$Breast collar$g$, $g$A strap across the chest that keeps the saddle from sliding back.$g$, 'tack', null),
($g$Back cinch$g$, $g$The rear cinch on a western saddle. Keep it snug enough that a hoof can't get caught in it.$g$, 'tack', null),
($g$Latigo$g$, $g$The long leather strap used to tighten the front cinch on a western saddle.$g$, 'tack', null),
($g$Cinch$g$, $g$The wide strap under the belly that holds a western saddle on.$g$, 'tack', null),
($g$Girth$g$, $g$The strap under the belly that holds an English saddle on.$g$, 'tack', null),
($g$Splint boots$g$, $g$Boots that protect the inside of the lower legs from knocks by the other feet.$g$, 'tack', null),
($g$Bell boots$g$, $g$Bell-shaped boots around the hoof that protect the heel and coronet band from being stepped on.$g$, 'tack', null),
($g$Martingale$g$, $g$A strap from the girth to the reins or noseband that limits how high a horse can raise its head.$g$, 'tack', null),
($g$Tie-down$g$, $g$A western strap from the cinch to the noseband, like a standing martingale, used in some speed events.$g$, 'tack', null),
($g$Halter$g$, $g$Headgear without a bit, used to lead and tie a horse.$g$, 'tack', null),
($g$Lead rope$g$, $g$The rope clipped to the halter for leading and tying.$g$, 'tack', null),
($g$Saddle horn$g$, $g$The knob on the front of a western saddle, used for dallying and to hold onto.$g$, 'tack', null),
($g$Cantle$g$, $g$The raised back of the saddle seat.$g$, 'tack', null),
($g$Gullet$g$, $g$The open channel under a saddle that keeps pressure off the horse's spine. Its width must fit the withers.$g$, 'tack', null),
($g$Fender$g$, $g$The wide leather piece on a western saddle between the seat and the stirrup.$g$, 'tack', null),
($g$Saddle pad$g$, $g$The pad under the saddle that cushions and absorbs sweat. Keep it clean to avoid rubs.$g$, 'tack', null),
($g$Breakaway halter$g$, $g$A halter with a leather crown piece that breaks under heavy pressure, so a caught horse can get free.$g$, 'tack', null),
($g$Quick-release knot$g$, $g$A knot used to tie horses that comes undone fast with one pull of the loose end.$g$, 'tack', null),
($g$Bay$g$, $g$A brown body with a black mane, tail and lower legs (black points).$g$, 'colors', null),
($g$Chestnut$g$, $g$A red or copper body with a mane and tail of the same color or lighter, and no black points.$g$, 'colors', null),
($g$Sorrel$g$, $g$A lighter, red-gold chestnut. In many western breeds this is the common name for chestnut.$g$, 'colors', null),
($g$Black$g$, $g$A horse that is black all over, apart from any white markings. Some fade brownish in the sun.$g$, 'colors', null),
($g$Gray$g$, $g$A horse born a darker color that grows whiter with age, often almost white when older.$g$, 'colors', null),
($g$Palomino$g$, $g$A gold body with a white or light mane and tail.$g$, 'colors', null),
($g$Buckskin$g$, $g$A tan or gold body with black points.$g$, 'colors', null),
($g$Dun$g$, $g$A tan body with a dark stripe down the back, often with darker legs and leg bars.$g$, 'colors', null),
($g$Grulla$g$, $g$A smoky, mouse-gray dun with a dark dorsal stripe and dark points.$g$, 'colors', null),
($g$Red dun$g$, $g$A pale red dun with darker red points and a red dorsal stripe.$g$, 'colors', null),
($g$Roan$g$, $g$White hairs mixed evenly through the body coat, with a darker head and legs. Bay, red and blue roans are common.$g$, 'colors', null),
($g$Pinto$g$, $g$A horse with large patches of white and another color. Paint is a breed; pinto describes the color pattern.$g$, 'colors', null),
($g$Tobiano$g$, $g$A pinto pattern where white usually crosses the back, the legs are often white, and the head is usually dark.$g$, 'colors', null),
($g$Overo$g$, $g$A pinto pattern where white rarely crosses the back and the face often has bold white.$g$, 'colors', null),
($g$Appaloosa$g$, $g$A breed known for spotted coats, striped hooves and mottled skin around the eyes and muzzle.$g$, 'colors', null),
($g$Cremello$g$, $g$A very pale cream horse with blue eyes, from two copies of the cream gene on a chestnut base.$g$, 'colors', null),
($g$Perlino$g$, $g$A very pale cream horse with blue eyes and slightly darker points, from two copies of the cream gene on a bay base.$g$, 'colors', null),
($g$Champagne$g$, $g$A color gene that lightens the coat to a gold or tan shade, with mottled skin and light eyes.$g$, 'colors', null),
($g$Dorsal stripe$g$, $g$A dark stripe running along the spine, a sign of the dun gene.$g$, 'colors', null),
($g$Star$g$, $g$A white marking on the forehead.$g$, 'colors', null),
($g$Blaze$g$, $g$A wide white stripe down the face.$g$, 'colors', null),
($g$Snip$g$, $g$A small white marking between the nostrils.$g$, 'colors', null),
($g$Bald face$g$, $g$A very wide white marking that covers much of the face, often past the eyes.$g$, 'colors', null),
($g$Sock$g$, $g$A white marking that goes up the leg to about the fetlock. A stocking goes higher, toward the knee or hock.$g$, 'colors', null),
($g$Hand$g$, $g$The unit for measuring horse height. One hand is four inches, so 15.2 hands means 15 hands and 2 inches, measured at the withers.$g$, 'care', null),
($g$Withers$g$, $g$The bony ridge at the base of the neck, between the shoulder blades. Height is measured here.$g$, 'care', null),
($g$Fetlock$g$, $g$The joint just above the pastern, at the back of the lower leg.$g$, 'care', null),
($g$Pastern$g$, $g$The part of the leg between the fetlock and the hoof.$g$, 'care', null),
($g$Hock$g$, $g$The large joint in the middle of the hind leg, like a person's ankle.$g$, 'care', null),
($g$Frog$g$, $g$The V-shaped, rubbery pad on the bottom of the hoof that helps grip and absorb shock.$g$, 'care', null),
($g$Coronet band$g$, $g$The band at the top of the hoof where the hoof wall grows from.$g$, 'care', null),
($g$Walk$g$, $g$The slowest gait, with four beats.$g$, 'care', null),
($g$Trot$g$, $g$A two-beat gait where diagonal legs move together. A slow western trot is called a jog.$g$, 'care', null),
($g$Canter$g$, $g$A three-beat gait faster than the trot. In western riding a slow canter is called a lope.$g$, 'care', null),
($g$Gallop$g$, $g$The fastest gait, with four beats.$g$, 'care', null),
($g$Lead$g$, $g$At the canter or lope, the front leg that reaches farther forward. On a circle the horse usually leads with the inside leg.$g$, 'care', null),
($g$Diagonal$g$, $g$When posting the trot, rising and sitting with one pair of diagonal legs. Riders change diagonal when they change direction.$g$, 'care', null),
($g$Near side$g$, $g$The horse's left side, where people usually lead, tack up and mount.$g$, 'care', null),
($g$Off side$g$, $g$The horse's right side.$g$, 'care', null),
($g$Turnout$g$, $g$Time a horse spends loose in a pasture or paddock.$g$, 'care', null),
($g$Forage$g$, $g$Hay and pasture. It should be most of what a horse eats.$g$, 'care', null),
($g$Concentrate$g$, $g$Grain, pellets or other feeds that pack more energy into a small amount.$g$, 'care', null),
($g$Ration balancer$g$, $g$A small-serving feed that adds vitamins, minerals and protein without many calories.$g$, 'care', null),
($g$Easy keeper$g$, $g$A horse that stays at a good weight on little feed. A hard keeper needs more feed to hold weight.$g$, 'care', null),
($g$Bedding$g$, $g$Shavings, straw or pellets spread in a stall to soak up urine and give the horse a soft place to lie.$g$, 'care', null),
($g$Cross-ties$g$, $g$Two ties, one on each side of the halter, that hold a horse still in an aisle for grooming or tacking.$g$, 'care', null),
($g$Groundwork$g$, $g$Training done from the ground, such as leading, backing up and yielding, to build respect and trust.$g$, 'care', null),
($g$Lunging$g$, $g$Exercising a horse on a long line in a circle around the handler.$g$, 'care', null),
($g$Green horse$g$, $g$A horse with little training or experience.$g$, 'care', null),
($g$Herd bound$g$, $g$A horse that gets upset when taken away from its pasture mates. Barn sour is similar but about leaving the barn.$g$, 'care', null),
($g$Conformation$g$, $g$How a horse is built, such as its legs, back and neck, and how that affects how it moves.$g$, 'care', null),
($g$Hauling$g$, $g$Moving horses by trailer. Also used for competing on the road, as in hauling to races every weekend.$g$, 'care', null),
($g$Flight zone$g$, $g$The space around a horse that, when a person enters it, makes the horse move away. Knowing it helps you work safely.$g$, 'safety', null),
($g$Blind spots$g$, $g$Places a horse can't see well, such as directly behind it and right in front of its nose. Speak before you approach.$g$, 'safety', null),
($g$Riding helmet$g$, $g$A helmet made and certified for horseback riding. Many shows require one for young riders.$g$, 'safety', null),
($g$Safety stirrup$g$, $g$A stirrup designed to let the foot come free in a fall, so a rider isn't dragged.$g$, 'safety', null),
($g$Show bill$g$, $g$The list of classes, times, fees and rules for a show. English shows often call it a prize list or premium book.$g$, 'showing', null),
($g$Order of go$g$, $g$The posted order in which riders compete in a class.$g$, 'showing', null),
($g$In-gate$g$, $g$The gate where riders enter the show arena. The in-gate person keeps the class moving.$g$, 'showing', null),
($g$Showmanship$g$, $g$A class where the handler shows the horse from the ground and is judged on preparation and presentation.$g$, 'showing', null),
($g$Horsemanship$g$, $g$A western class judged on the rider's position and control while riding a pattern.$g$, 'showing', null),
($g$Trail class$g$, $g$A class where horse and rider complete obstacles such as gates, bridges and poles.$g$, 'showing', null),
($g$Ranch riding$g$, $g$A class that shows a horse moving like a good ranch horse, with natural gaits and willing transitions.$g$, 'showing', null),
($g$Western pleasure$g$, $g$A class judged on a horse that moves smoothly and calmly at a walk, jog and lope on a loose rein.$g$, 'showing', null),
($g$Amateur$g$, $g$A rider who does not earn money from training or showing horses, under an association's own definition.$g$, 'showing', null),
($g$Youth$g$, $g$Classes for riders under a set age, usually under 18 or 19, depending on the association.$g$, 'showing', null),
($g$Points$g$, $g$Credit earned by placing in classes, counted toward awards and year-end standings.$g$, 'showing', null),
($g$Standings$g$, $g$The running total of points or earnings for riders and horses during a season.$g$, 'showing', null)
on conflict do nothing;


-- ===========================================================================
-- 7. GRANTS (row rules still decide rows). anon gets nothing.
-- ===========================================================================
revoke all on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_progress, horsegpt.learn_quizzes,
  horsegpt.learn_quiz_questions, horsegpt.learn_quiz_attempts, horsegpt.learn_patterns, horsegpt.learn_videos,
  horsegpt.learn_voice_notes from anon, authenticated;
grant select, delete on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_patterns, horsegpt.learn_videos
  to authenticated;
grant insert (title, summary, topic, level, author_id, barn_id, status) on horsegpt.learn_courses to authenticated;
grant update (title, summary, topic, level, barn_id, status) on horsegpt.learn_courses to authenticated;
grant insert (course_id, position, title, minutes, body, audio_path, video_provider, video_key) on horsegpt.learn_lessons to authenticated;
grant update (position, title, minutes, body, audio_path, video_provider, video_key) on horsegpt.learn_lessons to authenticated;
grant insert (title, discipline, organization, official_url, steps, notes, file_path, file_name, file_shared, author_id,
  barn_id, status) on horsegpt.learn_patterns to authenticated;
grant update (title, discipline, organization, official_url, steps, notes, file_path, file_name, file_shared, barn_id, status)
  on horsegpt.learn_patterns to authenticated;
grant insert (title, about, topic, provider, video_key, file_path, course_id, author_id, barn_id, status)
  on horsegpt.learn_videos to authenticated;
grant update (title, about, topic, course_id, barn_id, status) on horsegpt.learn_videos to authenticated;
grant select, delete on horsegpt.learn_progress to authenticated;
grant select on horsegpt.learn_quizzes, horsegpt.learn_quiz_attempts to authenticated;
-- quiz questions: never the right answer or its explanation (scoring happens in learn_quiz_submit)
grant select (id, quiz_id, position, prompt, choices, created_at) on horsegpt.learn_quiz_questions to authenticated;
grant select, delete on horsegpt.learn_voice_notes to authenticated;
grant all on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_progress, horsegpt.learn_quizzes,
  horsegpt.learn_quiz_questions, horsegpt.learn_quiz_attempts, horsegpt.learn_patterns, horsegpt.learn_videos,
  horsegpt.learn_voice_notes to service_role;

do $$
declare
  v_mine text[] := array['learn_item_visible', 'learn_course_visible', 'learn_course_editable', 'learn_quiz_visible',
    'learn_author_name', 'learn_steps_ok', 'learn_choices_ok', 'learn_guard', 'learn_lesson_guard', 'learn_lesson_after',
    'learn_file_ok', 'learn_courses_list', 'learn_continue', 'learn_course_get', 'learn_lessons_list', 'learn_lesson_get',
    'learn_progress_set', 'learn_quiz_get', 'learn_quiz_submit', 'learn_attempt_get', 'learn_question_add',
    'learn_question_delete', 'learn_questions_for_editor', 'glossary_search', 'learn_patterns_list', 'learn_pattern_get',
    'learn_videos_list', 'learn_video_get', 'learn_voice_list', 'learn_voice_send', 'learn_voice_played',
    'learn_review_queue', 'learn_admin_set'];
  r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (v_mine) loop
    execute 'revoke all on function ' || r.f || ' from public, anon';
  end loop;
end $$;

-- helpers used inside row rules, check constraints and storage rules (must be callable by the signed-in role)
grant execute on function horsegpt.learn_item_visible(uuid, uuid, text, timestamptz), horsegpt.learn_course_visible(uuid),
  horsegpt.learn_course_editable(uuid), horsegpt.learn_quiz_visible(uuid), horsegpt.learn_author_name(uuid),
  horsegpt.learn_steps_ok(text[]), horsegpt.learn_choices_ok(text[]), horsegpt.learn_file_ok(text)
  to authenticated;
-- member and admin functions
grant execute on function horsegpt.learn_courses_list(text), horsegpt.learn_continue(int), horsegpt.learn_course_get(text),
  horsegpt.learn_lessons_list(uuid), horsegpt.learn_lesson_get(text, text), horsegpt.learn_progress_set(uuid, boolean),
  horsegpt.learn_quiz_get(uuid), horsegpt.learn_quiz_submit(uuid, int[]), horsegpt.learn_attempt_get(uuid),
  horsegpt.learn_question_add(uuid, text, text[], int, text), horsegpt.learn_question_delete(uuid),
  horsegpt.learn_questions_for_editor(uuid), horsegpt.glossary_search(text, text, text, int),
  horsegpt.learn_patterns_list(text), horsegpt.learn_pattern_get(uuid), horsegpt.learn_videos_list(text),
  horsegpt.learn_video_get(uuid), horsegpt.learn_voice_list(), horsegpt.learn_voice_send(bigint, text, text, int),
  horsegpt.learn_voice_played(uuid), horsegpt.learn_review_queue(), horsegpt.learn_admin_set(text, uuid, text)
  to authenticated;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table this file creates has row security on (forced) and nothing for signed-out visitors.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['horsegpt.learn_courses', 'horsegpt.learn_lessons', 'horsegpt.learn_progress',
    'horsegpt.learn_quizzes', 'horsegpt.learn_quiz_questions', 'horsegpt.learn_quiz_attempts', 'horsegpt.learn_patterns',
    'horsegpt.learn_videos', 'horsegpt.learn_voice_notes', 'horsegpt.glossary_terms'] loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from anon', t);
  end loop;
end $$;
-- the learn-media bucket stays private
update storage.buckets set public = false where id = 'learn-media';

-- ===== PART: 20261217040000_horsegpt_wave5_content.sql =====
-- HorseGPT Wave 5: content (2026-12-17). Horse news and podcasts, sponsors and "Sponsored" cards, the pros directory,
-- the jobs board, remote coaching on ride videos, and the done-for-you entry / custom software request forms.
-- Target: Supabase project "HorseGPT APP", schema horsegpt only (plus one extra read rule on the private care-files
-- bucket). Nothing here touches fleet_ops, mail or public.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   News (#60/#264)
--     * Admins keep a list of public news and podcast feeds (RSS/Atom). A new feed starts "unchecked" and members
--       never see it until the server has read it once without errors.
--     * The server reads each feed at most every 30 minutes, and keeps only the headline, link, date, a short
--       summary (300 letters at most, no formatting) and a podcast's audio link. Never the full article.
--     * Members follow sources and topics; "Following" shows only those.
--   Sponsors (#61)
--     * Admins keep a short list of sponsors. Members see them as cards clearly labelled "Sponsored". No ad
--       network, no tracking, and nobody under 13 ever sees them (nor event sponsor lists).
--   Directory (#69)
--     * A business, trainer, farm or organization page can be listed in the pros directory with what it does
--       (vet, farrier, boarding barn ...) and, if the owner wants, a map point for "near me".
--     * From the directory a member can open the page, message the owner, or save the business to their own
--       private list of pros ("Vets, farriers and other pros").
--   Jobs (#70)
--     * Job and working-student posts by members 18 or older. Posts can't ask for anyone under 18, can't hold a
--       phone number or email (contact is only by HorseGPT message), and end after at most 90 days.
--     * Anyone can report a post; three reports hide it until an admin looks. Under-18 members can read posts but
--       can't answer them.
--   Remote coaching (#51/#280)
--     * A rider shares a ride video with a coach (another member). The coach can watch it and leave comments at a
--       time in the video; the rider sees them. Sharing follows the message rules (blocks, and under-18 riders only
--       share with people they follow or ride with).
--   Services (#205/#206)
--     * Requests for the done-for-you entry service and for custom software / white-label become a support ticket,
--       so a person answers within 2 business days.
--
-- UNDO (run as the database owner; removes everything this file adds)
--   drop policy if exists horsegpt_care_files_coach_select on storage.objects;
--   drop policy if exists video_comments_coach_select on horsegpt.video_comments;
--   drop policy if exists video_comments_coach_insert on horsegpt.video_comments;
--   drop trigger if exists video_comments_notify on horsegpt.video_comments;
--   drop table if exists horsegpt.service_requests, horsegpt.video_shares, horsegpt.job_contacts, horsegpt.job_reports,
--     horsegpt.job_posts, horsegpt.sponsors, horsegpt.news_follows, horsegpt.news_items, horsegpt.news_sources cascade;
--   alter table horsegpt.providers drop column source_profile_id;
--   alter table horsegpt.profiles drop constraint profiles_service_kind_pages, drop column service_kind,
--     drop column lat, drop column lng;
--   -- then drop every function listed in v_mine in the grants section at the end (same loop as 20261216140000).

-- ===========================================================================
-- 0. small helpers
-- ===========================================================================
-- Has this member told us they are 18 or older (or turned 18 since)? Unknown age = no.
create or replace function horsegpt.is_confirmed_adult(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user
                   and (a.adult_on is null or a.adult_on <= current_date)
                   and (a.is_18_plus is true or a.age_group = '18_plus' or (a.adult_on is not null and a.adult_on <= current_date)));
$$;

-- Under 13? (parent-managed children have no login; this is a second lock for ads and sponsor lists.)
create or replace function horsegpt.is_under_13_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.adult_on > current_date + interval '5 years');
$$;

-- May the signed-in member see sponsors? (signed-in member, not under 13)
create or replace function horsegpt.sponsors_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and not horsegpt.is_under_13_account((select auth.uid()));
$$;

-- ===========================================================================
-- 1. NEWS (#60/#264)
-- ===========================================================================
create table horsegpt.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind text not null default 'publication' check (kind in ('publication', 'podcast')),
  site_url text check (site_url is null or (site_url ~ '^https://[^ ]+$' and char_length(site_url) <= 500)),
  feed_url text not null unique check (feed_url ~ '^https://[^ ]+$' and char_length(feed_url) <= 500),
  topics text[] not null default '{}' check (cardinality(topics) <= 8 and topics <@ array['general', 'health', 'training',
    'barrel_racing', 'reining', 'cutting', 'roping', 'rodeo', 'dressage', 'eventing', 'hunter_jumper', 'racing', 'breeding',
    'western', 'english', 'trail', 'youth', 'business']::text[]),
  status text not null default 'unchecked' check (status in ('unchecked', 'ok', 'failing', 'off')),
  last_fetched_at timestamptz,
  last_ok_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  fail_count int not null default 0 check (fail_count >= 0),
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_sources_status_idx on horsegpt.news_sources (status, last_fetched_at);
create index news_sources_added_by_idx on horsegpt.news_sources (added_by);
create trigger news_sources_touch before update on horsegpt.news_sources
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.news_sources enable row level security;
alter table horsegpt.news_sources force row level security;

create table horsegpt.news_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references horsegpt.news_sources (id) on delete cascade,
  guid text not null check (char_length(guid) between 1 and 500),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  link text not null check (link ~ '^https?://[^ ]+$' and char_length(link) <= 1000),
  published_at timestamptz,
  summary text check (summary is null or char_length(summary) <= 300),
  audio_url text check (audio_url is null or (audio_url ~ '^https://[^ ]+$' and char_length(audio_url) <= 1000)),
  audio_type text check (audio_type is null or audio_type ~ '^audio/[a-z0-9.+-]{1,40}$'),
  fetched_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  unique (source_id, guid)
);
create index news_items_published_idx on horsegpt.news_items (published_at desc nulls last);
create index news_items_source_idx on horsegpt.news_items (source_id, published_at desc nulls last);
create index news_items_hidden_by_idx on horsegpt.news_items (hidden_by);
alter table horsegpt.news_items enable row level security;
alter table horsegpt.news_items force row level security;

-- A member follows a source (target = its id) or a topic (target = topic code).
create table horsegpt.news_follows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('source', 'topic')),
  target text not null check (char_length(target) between 2 and 60),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target),
  constraint news_follows_target_ok check (
    (kind = 'source' and target ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    or (kind = 'topic' and target ~ '^[a-z_]{2,40}$'))
);
alter table horsegpt.news_follows enable row level security;
alter table horsegpt.news_follows force row level security;

create policy news_sources_select on horsegpt.news_sources for select to authenticated
  using (horsegpt.is_member() and (status = 'ok' or horsegpt.is_admin()));
create policy news_sources_admin_insert on horsegpt.news_sources for insert to authenticated with check (horsegpt.is_admin());
create policy news_sources_admin_update on horsegpt.news_sources for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy news_sources_admin_delete on horsegpt.news_sources for delete to authenticated using (horsegpt.is_admin());

create policy news_items_select on horsegpt.news_items for select to authenticated
  using (horsegpt.is_member() and (horsegpt.is_admin() or (hidden_at is null and exists (
    select 1 from horsegpt.news_sources s where s.id = source_id and s.status = 'ok'))));
create policy news_items_admin_update on horsegpt.news_items for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());

create policy news_follows_select on horsegpt.news_follows for select to authenticated using (user_id = (select auth.uid()));
-- (counted in a helper so the rule doesn't read its own table under row security)
create or replace function horsegpt.news_follow_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt.news_follows f where f.user_id = (select auth.uid());
$$;
create policy news_follows_insert on horsegpt.news_follows for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.news_follow_count() < 200);
create policy news_follows_delete on horsegpt.news_follows for delete to authenticated using (user_id = (select auth.uid()));

-- Latest headlines for the signed-in member. p_scope 'following' = followed sources or topics only.
create or replace function horsegpt.news_feed(p_scope text default 'all', p_topic text default null, p_source uuid default null,
  p_before timestamptz default null, p_limit int default 30)
returns table (id uuid, title text, link text, published_at timestamptz, summary text, audio_url text, audio_type text,
               source_id uuid, source_name text, source_kind text, site_url text, topics text[])
language sql stable set search_path = '' as $$
  select i.id, i.title, i.link, i.published_at, i.summary, i.audio_url, i.audio_type,
         s.id, s.name, s.kind, s.site_url, s.topics
  from horsegpt.news_items i join horsegpt.news_sources s on s.id = i.source_id
  where s.status = 'ok' and i.hidden_at is null
    and (p_topic is null or p_topic = any (s.topics))
    and (p_source is null or s.id = p_source)
    and (p_before is null or coalesce(i.published_at, i.fetched_at) < p_before)
    and (coalesce(p_scope, 'all') <> 'following' or exists (
          select 1 from horsegpt.news_follows f
          where f.user_id = (select auth.uid())
            and ((f.kind = 'source' and f.target = s.id::text) or (f.kind = 'topic' and f.target = any (s.topics)))))
  order by coalesce(i.published_at, i.fetched_at) desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- SERVER ONLY. Picks feeds due for a read (not read in 30 minutes; or one named feed when an admin taps
-- "Check now") and stamps them, so two page views never read the same feed twice.
create or replace function horsegpt.svc_news_claim(p_limit int default 6, p_source uuid default null)
returns table (id uuid, feed_url text, kind text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
    with due as (
      select x.id from horsegpt.news_sources x
      where x.status <> 'off'
        and ((p_source is not null and x.id = p_source)
             or (p_source is null and (x.last_fetched_at is null or x.last_fetched_at < now() - interval '30 minutes')))
      order by x.last_fetched_at nulls first
      limit greatest(1, least(coalesce(p_limit, 6), 20))
      for update skip locked
    ), u as (
      update horsegpt.news_sources s set last_fetched_at = now()
      from due where s.id = due.id
      returning s.id, s.feed_url, s.kind
    )
    select u.id, u.feed_url, u.kind from u;
end $$;

-- SERVER ONLY. Saves one feed read. p_items: [{guid, title, link, published_at, summary, audio_url, audio_type}].
-- Bad items are skipped. A feed that was fine keeps showing through two failed reads in a row.
create or replace function horsegpt.svc_news_ingest(p_source uuid, p_ok boolean, p_error text, p_items jsonb)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int := 0; it jsonb; v_pub timestamptz;
begin
  if not exists (select 1 from horsegpt.news_sources s where s.id = p_source) then return 0; end if;
  if not coalesce(p_ok, false) then
    update horsegpt.news_sources s
       set fail_count = s.fail_count + 1, last_error = left(coalesce(p_error, 'read failed'), 300),
           status = case when s.status = 'off' then 'off' when s.status = 'ok' and s.fail_count + 1 < 3 then 'ok' else 'failing' end
     where s.id = p_source;
    return 0;
  end if;
  for it in select value from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) limit 60 loop
    begin
      v_pub := nullif(it ->> 'published_at', '')::timestamptz;
      if v_pub > now() + interval '1 day' then v_pub := now(); end if;
      insert into horsegpt.news_items (source_id, guid, title, link, published_at, summary, audio_url, audio_type)
      values (p_source, left(it ->> 'guid', 500), left(btrim(it ->> 'title'), 300), it ->> 'link', v_pub,
              nullif(left(btrim(coalesce(it ->> 'summary', '')), 300), ''), nullif(it ->> 'audio_url', ''), nullif(it ->> 'audio_type', ''))
      on conflict (source_id, guid) do update
        set title = excluded.title, link = excluded.link, summary = excluded.summary,
            published_at = coalesce(excluded.published_at, horsegpt.news_items.published_at),
            audio_url = excluded.audio_url, audio_type = excluded.audio_type;
      v_n := v_n + 1;
    exception when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow
                   or string_data_right_truncation then
      null; -- skip a bad item, keep the rest
    end;
  end loop;
  update horsegpt.news_sources s
     set status = case when s.status = 'off' then 'off' else 'ok' end, last_ok_at = now(), fail_count = 0, last_error = null
   where s.id = p_source;
  -- keep the newest 200 per source
  delete from horsegpt.news_items i
   where i.source_id = p_source and i.id not in (
     select k.id from horsegpt.news_items k where k.source_id = p_source
     order by coalesce(k.published_at, k.fetched_at) desc limit 200);
  return v_n;
end $$;

-- Seed: public feeds of horse publications. Hidden from members until the first good read (status 'unchecked').
insert into horsegpt.news_sources (name, kind, site_url, feed_url, topics, added_by) values
  ('The Horse', 'publication', 'https://thehorse.com', 'https://thehorse.com/feed/', array['health', 'general'], null),
  ('Horse & Rider', 'publication', 'https://horseandrider.com', 'https://horseandrider.com/feed/', array['western', 'training', 'trail'], null),
  ('Practical Horseman', 'publication', 'https://practicalhorsemanmag.com', 'https://practicalhorsemanmag.com/feed/', array['english', 'hunter_jumper', 'eventing'], null),
  ('Dressage Today', 'publication', 'https://dressagetoday.com', 'https://dressagetoday.com/feed/', array['dressage', 'english'], null),
  ('EquiManagement', 'publication', 'https://equimanagement.com', 'https://equimanagement.com/feed/', array['health', 'business'], null),
  ('Paulick Report', 'publication', 'https://paulickreport.com', 'https://paulickreport.com/feed/', array['racing'], null),
  ('Horse Network', 'publication', 'https://horsenetwork.com', 'https://horsenetwork.com/feed/', array['general', 'english'], null)
on conflict (feed_url) do nothing;

-- ===========================================================================
-- 2. SPONSORS (#61)
-- ===========================================================================
create table horsegpt.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  blurb text check (blurb is null or char_length(blurb) <= 280),
  website text not null check (website ~ '^https://[^ ]+$' and char_length(website) <= 500),
  cta_label text not null default 'Visit website' check (char_length(btrim(cta_label)) between 2 and 40),
  status text not null default 'active' check (status in ('active', 'paused')),
  starts_on date,
  ends_on date,
  sort int not null default 100,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sponsors_dates check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index sponsors_status_idx on horsegpt.sponsors (status, sort);
create index sponsors_created_by_idx on horsegpt.sponsors (created_by);
create trigger sponsors_touch before update on horsegpt.sponsors
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.sponsors enable row level security;
alter table horsegpt.sponsors force row level security;
create policy sponsors_select on horsegpt.sponsors for select to authenticated
  using (horsegpt.is_admin() or (horsegpt.sponsors_allowed() and status = 'active'
         and (starts_on is null or starts_on <= current_date) and (ends_on is null or ends_on >= current_date)));
create policy sponsors_admin_insert on horsegpt.sponsors for insert to authenticated with check (horsegpt.is_admin());
create policy sponsors_admin_update on horsegpt.sponsors for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy sponsors_admin_delete on horsegpt.sponsors for delete to authenticated using (horsegpt.is_admin());

-- ===========================================================================
-- 3. DIRECTORY OF PROS (#69)
-- ===========================================================================
alter table horsegpt.profiles
  add column service_kind text check (service_kind is null or service_kind in ('vet', 'farrier', 'dentist', 'chiropractor',
    'therapist', 'trainer', 'boarding_barn', 'hauler', 'feed_store', 'tack_store', 'breeding_station', 'insurance', 'other')),
  add column lat numeric(8,5) check (lat is null or lat between -90 and 90),
  add column lng numeric(8,5) check (lng is null or lng between -180 and 180),
  add constraint profiles_service_kind_pages check (
    service_kind is null or (kind::text in ('business', 'trainer', 'farm', 'organization') and not is_minor)),
  add constraint profiles_lat_lng_pair check ((lat is null) = (lng is null));
create index profiles_service_kind_idx on horsegpt.profiles (service_kind, state) where service_kind is not null;

-- Which directory page a saved pro came from (so "Saved" shows and it isn't saved twice).
alter table horsegpt.providers add column source_profile_id uuid references horsegpt.profiles (id) on delete set null;
create index providers_source_profile_idx on horsegpt.providers (source_profile_id);

-- Directory search. Runs with the caller's own read rules (hidden, blocked, private and team pages drop out).
-- Near me: with a map point, nearest listed pages first (distance in whole km); otherwise same city, then name.
create or replace function horsegpt.directory_search(p_q text default null, p_kind text default null, p_state text default null,
  p_city text default null, p_lat numeric default null, p_lng numeric default null, p_limit int default 30)
returns table (id uuid, slug text, name text, page_kind text, service_kind text, city text, state text, photo_path text,
               verified boolean, about text, distance_km int, saved boolean)
language sql stable set search_path = '' as $$
  select p.id, p.slug, p.name, p.kind::text, p.service_kind, p.city, p.state, p.photo_path, p.verified_at is not null,
         left(p.about, 200),
         case when p_lat is not null and p_lng is not null and p.lat is not null then
           round(6371 * 2 * asin(sqrt(power(sin(radians(p.lat - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2))))::int end,
         exists (select 1 from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = (select auth.uid()))
  from horsegpt.profiles p
  where horsegpt.is_member() and p.service_kind is not null and not p.is_minor and p.visibility = 'members'
    and p.hidden_at is null and not horsegpt.blocked_either(p.owner_id)
    and (p_kind is null or p.service_kind = p_kind)
    and (p_state is null or p.state = upper(p_state))
    and (coalesce(btrim(p_city), '') = '' or lower(p.city) = lower(btrim(p_city)))
    and (char_length(btrim(coalesce(p_q, ''))) < 2
         or position(lower(btrim(p_q)) in lower(p.name)) > 0
         or position(lower(btrim(p_q)) in lower(coalesce(p.about, ''))) > 0)
  order by
    case when p_lat is not null and p_lng is not null and p.lat is not null then
      power(p.lat - p_lat, 2) + power((p.lng - p_lng) * cos(radians(p_lat)), 2) end nulls last,
    p.verified_at is null, p.name
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- Save a directory page to my own private list of pros. Returns the provider row id (existing one if saved before).
create or replace function horsegpt.directory_save(p_profile uuid)
returns uuid language plpgsql volatile set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; p record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.name, x.slug, x.service_kind, x.city, x.state into p
  from horsegpt.profiles x where x.id = p_profile and x.service_kind is not null and not x.is_minor and x.hidden_at is null;
  if p.id is null then raise exception 'HG_NOT_FOUND: that page is not in the directory' using errcode = '22023'; end if;
  select v.id into v_id from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = v_me and v.barn_id is null;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.providers (created_by, kind, name, city, state, notes, source_profile_id)
  values (v_me,
          case when p.service_kind in ('vet', 'farrier', 'dentist', 'chiropractor', 'therapist', 'trainer', 'hauler', 'feed_store',
                                       'breeding_station', 'insurance') then p.service_kind else 'other' end,
          p.name, p.city, p.state, 'From the HorseGPT directory: /profiles/' || p.slug, p.id)
  returning id into v_id;
  return v_id;
end $$;

-- ===========================================================================
-- 4. JOBS BOARD (#70)
-- ===========================================================================
create table horsegpt.job_posts (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,   -- posting for one of my pages (optional)
  title text not null check (char_length(btrim(title)) between 3 and 120),
  kind text not null check (kind in ('full_time', 'part_time', 'seasonal', 'working_student', 'day_work', 'contract')),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  pay_text text check (pay_text is null or char_length(pay_text) <= 120),
  housing boolean not null default false,
  description text not null check (char_length(btrim(description)) between 20 and 4000),
  min_age smallint not null default 18 check (min_age between 18 and 99),  -- job posts never target minors
  expires_on date not null default (current_date + 30),
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  report_count int not null default 0 check (report_count >= 0),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_posts_list_idx on horsegpt.job_posts (created_at desc) where status = 'open' and hidden_at is null;
create index job_posts_poster_idx on horsegpt.job_posts (poster_id, created_at desc);
create index job_posts_profile_idx on horsegpt.job_posts (profile_id);
create index job_posts_hidden_by_idx on horsegpt.job_posts (hidden_by);
create trigger job_posts_touch before update on horsegpt.job_posts
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.job_posts enable row level security;
alter table horsegpt.job_posts force row level security;

create table horsegpt.job_reports (
  job_id uuid not null references horsegpt.job_posts (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  primary key (job_id, reporter)
);
create index job_reports_reporter_idx on horsegpt.job_reports (reporter);
alter table horsegpt.job_reports enable row level security;
alter table horsegpt.job_reports force row level security;

-- Who answered a post (the message itself lives in the private messages lockbox).
create table horsegpt.job_contacts (
  job_id uuid not null references horsegpt.job_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (job_id, user_id)
);
create index job_contacts_user_idx on horsegpt.job_contacts (user_id);
alter table horsegpt.job_contacts enable row level security;
alter table horsegpt.job_contacts force row level security;

-- Rules a row policy can't say: adults only, own page, no phone or email in the text, 90 days at most, 5 posts a
-- day, and the moderation fields only through admins or the report function.
create or replace function horsegpt.guard_job_posts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_internal boolean := coalesce(current_setting('horsegpt.job_internal', true), 'off') = 'on';
        v_admin boolean := horsegpt.is_admin();
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null or new.report_count <> 0 then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_confirmed_adult(new.poster_id) then
      raise exception 'HG_ADULTS_ONLY: job posts are for members 18 or older' using errcode = '42501';
    end if;
    if not v_admin and (select count(*) from horsegpt.job_posts j
                        where j.poster_id = new.poster_id and j.created_at > now() - interval '1 day') >= 5 then
      raise exception 'HG_JOB_LIMIT: 5 job posts a day' using errcode = '54000';
    end if;
  else
    if new.poster_id is distinct from old.poster_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by
        or new.report_count is distinct from old.report_count) and not v_admin and not v_internal then
      raise exception 'Only an admin can change that' using errcode = '42501';
    end if;
  end if;
  if new.profile_id is not null and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id)
     and not exists (select 1 from horsegpt.profiles p where p.id = new.profile_id and p.owner_id = new.poster_id and not p.is_minor) then
    raise exception 'HG_NOT_YOUR_PAGE: post for a page you own' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' or new.expires_on is distinct from old.expires_on)
     and not v_internal and (new.expires_on < current_date or new.expires_on > current_date + 90) then
    raise exception 'HG_JOB_EXPIRY: pick an end date within 90 days' using errcode = '22023';
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description or new.title is distinct from old.title
      or new.pay_text is distinct from old.pay_text)
     and (concat_ws(' ', new.title, new.description, new.pay_text) ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
          or concat_ws(' ', new.title, new.description, new.pay_text) ~ '\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}') then
    raise exception 'HG_NO_CONTACT: leave out phone numbers and emails; people answer by HorseGPT message' using errcode = '22023';
  end if;
  if new.hidden_at is not null and new.hidden_by is null and v_admin then new.hidden_by := (select auth.uid()); end if;
  if new.hidden_at is null then new.hidden_by := null; end if;
  return new;
end $$;
create trigger job_posts_guard before insert or update on horsegpt.job_posts
  for each row execute function horsegpt.guard_job_posts();

create policy job_posts_select on horsegpt.job_posts for select to authenticated
  using (horsegpt.is_member() and (poster_id = (select auth.uid()) or horsegpt.is_admin()
         or (hidden_at is null and status = 'open' and expires_on >= current_date
             and horsegpt.account_active(poster_id) and not horsegpt.blocked_either(poster_id))));
create policy job_posts_insert on horsegpt.job_posts for insert to authenticated
  with check (poster_id = (select auth.uid()) and horsegpt.is_member());
create policy job_posts_update on horsegpt.job_posts for update to authenticated
  using ((poster_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((poster_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy job_posts_delete on horsegpt.job_posts for delete to authenticated
  using (poster_id = (select auth.uid()) or horsegpt.is_admin());

create policy job_reports_select on horsegpt.job_reports for select to authenticated
  using (reporter = (select auth.uid()) or horsegpt.is_admin());

create policy job_contacts_select on horsegpt.job_contacts for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin()
         or exists (select 1 from horsegpt.job_posts j where j.id = job_id and j.poster_id = (select auth.uid())));

-- The board (caller's own read rules apply). mine = I posted it.
create or replace function horsegpt.job_list(p_q text default null, p_kind text default null, p_state text default null,
  p_mine boolean default false, p_before timestamptz default null, p_limit int default 30)
returns table (id uuid, title text, kind text, discipline text, city text, state text, pay_text text, housing boolean,
               expires_on date, status text, created_at timestamptz, poster_name text, page_name text, page_slug text,
               mine boolean, contacts int)
language sql stable set search_path = '' as $$
  select j.id, j.title, j.kind, j.discipline, j.city, j.state, j.pay_text, j.housing, j.expires_on,
         case when j.hidden_at is not null then 'hidden' when j.expires_on < current_date then 'expired' else j.status end,
         j.created_at, horsegpt.display_name(j.poster_id), p.name, p.slug, j.poster_id = (select auth.uid()),
         case when j.poster_id = (select auth.uid()) then (select count(*)::int from horsegpt.job_contacts c where c.job_id = j.id) end
  from horsegpt.job_posts j left join horsegpt.profiles p on p.id = j.profile_id
  where (case when coalesce(p_mine, false) then j.poster_id = (select auth.uid())
              else j.status = 'open' and j.hidden_at is null and j.expires_on >= current_date end)
    and (p_kind is null or j.kind = p_kind)
    and (p_state is null or j.state = upper(p_state))
    and (char_length(btrim(coalesce(p_q, ''))) < 2
         or position(lower(btrim(p_q)) in lower(j.title || ' ' || coalesce(j.discipline, '') || ' ' || j.description)) > 0)
    and (p_before is null or j.created_at < p_before)
  order by j.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- One post with what the viewer may do: can_contact = ok | own | minor | closed | youth_rule | unavailable | contacted
create or replace function horsegpt.job_get(p_id uuid)
returns table (id uuid, title text, kind text, discipline text, city text, state text, pay_text text, housing boolean,
               description text, min_age int, expires_on date, status text, created_at timestamptz, poster_name text,
               page_name text, page_slug text, mine boolean, contacts int, can_contact text, reported boolean)
language sql stable set search_path = '' as $$
  select j.id, j.title, j.kind, j.discipline, j.city, j.state, j.pay_text, j.housing, j.description, j.min_age::int,
         j.expires_on,
         case when j.hidden_at is not null then 'hidden' when j.expires_on < current_date then 'expired' else j.status end,
         j.created_at, horsegpt.display_name(j.poster_id), p.name, p.slug, j.poster_id = (select auth.uid()),
         case when j.poster_id = (select auth.uid()) then (select count(*)::int from horsegpt.job_contacts c where c.job_id = j.id) end,
         case when j.poster_id = (select auth.uid()) then 'own'
              when horsegpt.is_minor_account((select auth.uid())) then 'minor'
              when j.status <> 'open' or j.hidden_at is not null or j.expires_on < current_date then 'closed'
              when exists (select 1 from horsegpt.job_contacts c where c.job_id = j.id and c.user_id = (select auth.uid())) then 'contacted'
              when horsegpt.dm_can_message(j.poster_id) = 'ok' then 'ok'
              else horsegpt.dm_can_message(j.poster_id) end,
         exists (select 1 from horsegpt.job_reports r where r.job_id = j.id and r.reporter = (select auth.uid()))
  from horsegpt.job_posts j left join horsegpt.profiles p on p.id = j.profile_id
  where j.id = p_id;
$$;

-- Answer a post: opens (or reuses) the message thread with the poster and sends the first message. Returns the thread.
create or replace function horsegpt.job_contact(p_job uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j record; v_thread uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_JOB_ADULTS: job posts are answered by members 18 or older' using errcode = '42501';
  end if;
  select x.id, x.poster_id, x.title into j from horsegpt.job_posts x
  where x.id = p_job and x.status = 'open' and x.hidden_at is null and x.expires_on >= current_date
    and horsegpt.account_active(x.poster_id) and not horsegpt.blocked_either(x.poster_id);
  if j.id is null then raise exception 'HG_NOT_FOUND: this post is closed' using errcode = '22023'; end if;
  if j.poster_id = v_me then raise exception 'HG_OWN_ITEM: this is your own post' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 2 then raise exception 'HG_EMPTY: write a message' using errcode = '22023'; end if;
  v_thread := horsegpt.dm_open(j.poster_id);
  perform horsegpt.dm_send(v_thread, left('About your job post "' || j.title || '": ' || btrim(p_body), 4000));
  insert into horsegpt.job_contacts (job_id, user_id) values (j.id, v_me) on conflict do nothing;
  return v_thread;
end $$;

-- Report a post. Goes into the admins' report queue (against the poster, with the post named in the note);
-- three different reporters hide the post until an admin looks.
create or replace function horsegpt.job_report(p_job uuid, p_reason text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j record; v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.poster_id, x.title into j from horsegpt.job_posts x
  where x.id = p_job and (x.hidden_at is null or horsegpt.is_admin()) and not horsegpt.blocked_by_me(x.poster_id);
  if j.id is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if j.poster_id = v_me then raise exception 'HG_OWN_ITEM: you cannot report your own post' using errcode = '22023'; end if;
  perform horsegpt.report_item('member', j.poster_id, p_reason,
    left('Job post "' || j.title || '" (/jobs/' || j.id || ')' || coalesce(': ' || nullif(btrim(p_note), ''), ''), 1000));
  insert into horsegpt.job_reports (job_id, reporter, reason, note)
  values (j.id, v_me, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict do nothing returning true into v_new;
  if v_new then
    perform set_config('horsegpt.job_internal', 'on', true);
    update horsegpt.job_posts x set report_count = x.report_count + 1,
           hidden_at = case when x.report_count + 1 >= 3 and x.hidden_at is null then now() else x.hidden_at end
     where x.id = j.id;
    perform set_config('horsegpt.job_internal', 'off', true);
  end if;
  return 'ok';
end $$;

-- ===========================================================================
-- 5. REMOTE COACHING ON RIDE VIDEOS (#51/#280, flow #235)
-- ===========================================================================
create table horsegpt.video_shares (
  id uuid primary key default gen_random_uuid(),
  training_log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coach_id uuid not null references auth.users (id) on delete cascade,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (training_log_id, coach_id),
  constraint video_shares_not_self check (owner_id <> coach_id)
);
create index video_shares_coach_idx on horsegpt.video_shares (coach_id, created_at desc);
create index video_shares_owner_idx on horsegpt.video_shares (owner_id, created_at desc);
alter table horsegpt.video_shares enable row level security;
alter table horsegpt.video_shares force row level security;

-- Is the signed-in member an active coach on this log (shared, not taken back, rider active and not blocked)?
create or replace function horsegpt.coach_can(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.video_shares s
    where s.training_log_id = p_log and s.coach_id = (select auth.uid()) and s.revoked_at is null
      and horsegpt.account_active(s.owner_id) and not horsegpt.blocked_either(s.owner_id));
$$;

-- Storage rule helper: may the signed-in coach read this care-files object (the video of a log shared with them)?
create or replace function horsegpt.coach_video_can(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_name is not null and exists (
    select 1 from horsegpt.training_logs l
    where l.video_path = p_name and horsegpt.coach_can(l.id));
$$;

create or replace function horsegpt.guard_video_shares()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_why text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.training_logs l
                   where l.id = new.training_log_id and l.rider_id = new.owner_id and l.video_path is not null) then
      raise exception 'HG_NO_VIDEO: share one of your own rides that has a video' using errcode = '22023';
    end if;
    v_why := horsegpt.dm_can_message(new.coach_id);
    if v_why <> 'ok' then
      raise exception 'HG_COACH_NOT_ALLOWED: %', v_why using errcode = '42501';
    end if;
    if (select count(*) from horsegpt.video_shares s where s.owner_id = new.owner_id and s.created_at > now() - interval '1 day') >= 30 then
      raise exception 'HG_SHARE_LIMIT: 30 shares a day' using errcode = '54000';
    end if;
    perform horsegpt.notify(new.coach_id, 'messages', 'video_shared', horsegpt.display_name(new.owner_id) || ' shared a ride video with you',
      left(new.note, 300), '/coaching/' || new.training_log_id, new.owner_id, 'training_log', new.training_log_id);
  else
    if new.training_log_id is distinct from old.training_log_id or new.owner_id is distinct from old.owner_id
       or new.coach_id is distinct from old.coach_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger video_shares_guard before insert or update on horsegpt.video_shares
  for each row execute function horsegpt.guard_video_shares();

create policy video_shares_select on horsegpt.video_shares for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin()
         or (coach_id = (select auth.uid()) and revoked_at is null and horsegpt.account_active(owner_id)
             and not horsegpt.blocked_either(owner_id)));
create policy video_shares_insert on horsegpt.video_shares for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy video_shares_update on horsegpt.video_shares for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy video_shares_delete on horsegpt.video_shares for delete to authenticated using (owner_id = (select auth.uid()));

-- Extra (additive) rules on the barn-care tables: a coach reads and adds comments on a log shared with them.
create policy video_comments_coach_select on horsegpt.video_comments for select to authenticated
  using (horsegpt.coach_can(training_log_id));
create policy video_comments_coach_insert on horsegpt.video_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and horsegpt.coach_can(training_log_id));

-- The rider hears about a coach's comment (the coach hears about the rider's reply).
create or replace function horsegpt.on_video_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rider uuid; r record;
begin
  select l.rider_id into v_rider from horsegpt.training_logs l where l.id = new.training_log_id;
  if v_rider is distinct from new.author_id then
    perform horsegpt.notify(v_rider, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' commented on your ride video',
      left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
  else
    for r in select s.coach_id from horsegpt.video_shares s where s.training_log_id = new.training_log_id and s.revoked_at is null loop
      perform horsegpt.notify(r.coach_id, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' replied on a ride video',
        left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
    end loop;
  end if;
  return new;
end $$;
create trigger video_comments_notify after insert on horsegpt.video_comments
  for each row execute function horsegpt.on_video_comment();

-- My shared rides and rides shared with me (one row per log).
create or replace function horsegpt.coaching_list()
returns table (log_id uuid, role text, on_date date, what text, horse_name text, other_names text, comments int,
               last_comment_at timestamptz, shared_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select l.id, 'rider'::text as role, l.on_date, l.what, l.animal_id,
           (select string_agg(horsegpt.display_name(s.coach_id), ', ' order by s.created_at)
              from horsegpt.video_shares s where s.training_log_id = l.id and s.revoked_at is null) as others,
           (select max(s.created_at) from horsegpt.video_shares s where s.training_log_id = l.id) as shared_at
    from horsegpt.training_logs l
    where l.rider_id = (select auth.uid()) and l.video_path is not null
      and exists (select 1 from horsegpt.video_shares s where s.training_log_id = l.id)
  ), coached as (
    select l.id, 'coach'::text, l.on_date, l.what, l.animal_id, horsegpt.display_name(l.rider_id), s.created_at
    from horsegpt.video_shares s join horsegpt.training_logs l on l.id = s.training_log_id
    where s.coach_id = (select auth.uid()) and horsegpt.coach_can(l.id)
  )
  select x.id, x.role, x.on_date, x.what, a.name, x.others,
         (select count(*)::int from horsegpt.video_comments c where c.training_log_id = x.id),
         (select max(c.created_at) from horsegpt.video_comments c where c.training_log_id = x.id),
         x.shared_at
  from (select * from mine union all select * from coached) x
  left join horsegpt.animals a on a.id = x.animal_id
  where horsegpt.is_member()
  order by coalesce((select max(c.created_at) from horsegpt.video_comments c where c.training_log_id = x.id), x.shared_at) desc nulls last
  limit 200;
$$;

-- One shared ride for the rider or a coach. Rider's private notes go only to the rider; never GPS.
create or replace function horsegpt.coaching_log(p_log uuid)
returns table (log_id uuid, role text, on_date date, kind text, what text, minutes int, notes text, video_path text,
               horse_name text, rider_name text, share_note text, coaches jsonb)
language sql stable security definer set search_path = '' as $$
  select l.id, case when l.rider_id = (select auth.uid()) then 'rider' else 'coach' end, l.on_date, l.kind, l.what, l.minutes,
         case when l.rider_id = (select auth.uid()) then l.notes end, l.video_path, a.name, horsegpt.display_name(l.rider_id),
         (select s.note from horsegpt.video_shares s where s.training_log_id = l.id
            and (s.coach_id = (select auth.uid()) or l.rider_id = (select auth.uid())) order by s.created_at limit 1),
         case when l.rider_id = (select auth.uid()) then coalesce((
           select jsonb_agg(jsonb_build_object('share_id', s.id, 'name', horsegpt.display_name(s.coach_id), 'shared_at', s.created_at)
                            order by s.created_at)
           from horsegpt.video_shares s where s.training_log_id = l.id and s.revoked_at is null), '[]'::jsonb) end
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id
  where l.id = p_log and l.video_path is not null and horsegpt.is_member()
    and (l.rider_id = (select auth.uid()) or horsegpt.coach_can(l.id));
$$;

-- Comments on a shared ride, oldest first, with the author's shown name.
create or replace function horsegpt.coaching_comments(p_log uuid)
returns table (id uuid, at_ms int, body text, author_name text, mine boolean, from_rider boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.at_ms, c.body, horsegpt.display_name(c.author_id), c.author_id = (select auth.uid()),
         c.author_id = l.rider_id, c.created_at
  from horsegpt.video_comments c join horsegpt.training_logs l on l.id = c.training_log_id
  where c.training_log_id = p_log and horsegpt.is_member()
    and (l.rider_id = (select auth.uid()) or horsegpt.coach_can(l.id))
    and not horsegpt.blocked_either(c.author_id)
  order by c.at_ms, c.created_at
  limit 500;
$$;

-- Share a ride with a coach by member number. Returns the share id.
create or replace function horsegpt.coaching_share(p_log uuid, p_coach_no bigint, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_coach uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.user_id into v_coach from horsegpt.accounts a where a.member_no = p_coach_no and a.status = 'active';
  if v_coach is null then raise exception 'HG_NO_MEMBER: no member with that number' using errcode = '22023'; end if;
  if v_coach = (select auth.uid()) then raise exception 'HG_SELF: pick someone else as your coach' using errcode = '22023'; end if;
  insert into horsegpt.video_shares (training_log_id, owner_id, coach_id, note)
  values (p_log, (select auth.uid()), v_coach, nullif(left(btrim(coalesce(p_note, '')), 500), ''))
  on conflict (training_log_id, coach_id) do update set revoked_at = null, note = coalesce(excluded.note, horsegpt.video_shares.note)
  returning id into v_id;
  return v_id;
end $$;

-- Coaches read the shared video file in the private care-files bucket (extra rule; the bucket's own rules stay).
create policy horsegpt_care_files_coach_select on storage.objects for select to authenticated
  using (bucket_id = 'care-files' and horsegpt.coach_video_can(name));

-- ===========================================================================
-- 6. DONE-FOR-YOU ENTRY SERVICE (#205) AND CUSTOM SOFTWARE / WHITE-LABEL (#206)
-- ===========================================================================
create table horsegpt.service_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('entry_service', 'custom_software')),
  ticket_id uuid not null references horsegpt.support_tickets (id) on delete cascade,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 8000),
  created_at timestamptz not null default now()
);
create index service_requests_user_idx on horsegpt.service_requests (user_id, created_at desc);
create index service_requests_ticket_idx on horsegpt.service_requests (ticket_id);
alter table horsegpt.service_requests enable row level security;
alter table horsegpt.service_requests force row level security;
create policy service_requests_select on horsegpt.service_requests for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

-- Send a request: becomes a support ticket (a person answers within 2 business days). Returns the ticket.
create or replace function horsegpt.service_request_create(p_kind text, p_subject text, p_body text, p_details jsonb default '{}'::jsonb)
returns table (request_id uuid, ticket_id uuid, ticket_no bigint, due_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); t record; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('entry_service', 'custom_software') then raise exception 'HG_BAD_KIND: unknown service' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 10 then raise exception 'HG_EMPTY: tell us a bit more' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.service_requests s where s.user_id = v_me and s.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_SERVICE_LIMIT: 5 requests a day' using errcode = '54000';
  end if;
  select * into t from horsegpt.support_ticket_create('other',
    left((case p_kind when 'entry_service' then 'Entry service: ' else 'Custom software: ' end) || btrim(coalesce(p_subject, 'request')), 160),
    left(btrim(p_body), 8000), null, case p_kind when 'entry_service' then '/services/entries' else '/services/custom' end);
  insert into horsegpt.service_requests (user_id, kind, ticket_id, details)
  values (v_me, p_kind, t.id, case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end)
  returning id into v_id;
  return query select v_id, t.id, t.ticket_no, t.due_at;
end $$;

-- My requests with their ticket status.
create or replace function horsegpt.my_service_requests()
returns table (id uuid, kind text, ticket_id uuid, ticket_no bigint, subject text, status text, due_at timestamptz, created_at timestamptz)
language sql stable set search_path = '' as $$
  select r.id, r.kind, r.ticket_id, t.ticket_no, t.subject, t.status, t.due_at, r.created_at
  from horsegpt.service_requests r join horsegpt.support_tickets t on t.id = r.ticket_id
  where r.user_id = (select auth.uid())
  order by r.created_at desc limit 100;
$$;

-- ===========================================================================
-- 7. GRANTS
-- ===========================================================================
revoke all on horsegpt.news_sources, horsegpt.news_items, horsegpt.news_follows, horsegpt.sponsors, horsegpt.job_posts,
  horsegpt.job_reports, horsegpt.job_contacts, horsegpt.video_shares, horsegpt.service_requests from anon, authenticated;
grant select, insert (name, kind, site_url, feed_url, topics, status), update (name, kind, site_url, feed_url, topics, status),
  delete on horsegpt.news_sources to authenticated;
grant select, update (hidden_at, hidden_by) on horsegpt.news_items to authenticated;
grant select, insert (kind, target), delete on horsegpt.news_follows to authenticated;
grant select, insert (name, blurb, website, cta_label, status, starts_on, ends_on, sort),
  update (name, blurb, website, cta_label, status, starts_on, ends_on, sort), delete on horsegpt.sponsors to authenticated;
grant select, insert (profile_id, title, kind, discipline, city, state, pay_text, housing, description, min_age, expires_on),
  update (profile_id, title, kind, discipline, city, state, pay_text, housing, description, min_age, expires_on, status, hidden_at),
  delete on horsegpt.job_posts to authenticated;
grant select on horsegpt.job_reports, horsegpt.job_contacts, horsegpt.service_requests to authenticated;
grant select, insert (training_log_id, coach_id, note), update (note, revoked_at), delete on horsegpt.video_shares to authenticated;
grant all on horsegpt.news_sources, horsegpt.news_items, horsegpt.news_follows, horsegpt.sponsors, horsegpt.job_posts,
  horsegpt.job_reports, horsegpt.job_contacts, horsegpt.video_shares, horsegpt.service_requests to service_role;

do $$
declare
  v_mine text[] := array['news_follow_count', 'is_confirmed_adult', 'is_under_13_account', 'sponsors_allowed', 'news_feed', 'svc_news_claim',
    'svc_news_ingest', 'directory_search', 'directory_save', 'guard_job_posts', 'job_list', 'job_get', 'job_contact',
    'job_report', 'coach_can', 'coach_video_can', 'guard_video_shares', 'on_video_comment', 'coaching_list', 'coaching_log',
    'coaching_comments', 'coaching_share', 'service_request_create', 'my_service_requests'];
  r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (v_mine) loop
    execute 'revoke all on function ' || r.f || ' from public, anon, authenticated';
  end loop;
end $$;
-- helpers used in row rules and the storage rule
grant execute on function horsegpt.news_follow_count(), horsegpt.is_confirmed_adult(uuid), horsegpt.is_under_13_account(uuid), horsegpt.sponsors_allowed(),
  horsegpt.coach_can(uuid), horsegpt.coach_video_can(text) to authenticated;
-- member functions
grant execute on function horsegpt.news_feed(text, text, uuid, timestamptz, int),
  horsegpt.directory_search(text, text, text, text, numeric, numeric, int), horsegpt.directory_save(uuid),
  horsegpt.job_list(text, text, text, boolean, timestamptz, int), horsegpt.job_get(uuid), horsegpt.job_contact(uuid, text),
  horsegpt.job_report(uuid, text, text), horsegpt.coaching_list(), horsegpt.coaching_log(uuid), horsegpt.coaching_comments(uuid),
  horsegpt.coaching_share(uuid, bigint, text), horsegpt.service_request_create(text, text, text, jsonb),
  horsegpt.my_service_requests()
  to authenticated;
-- server only (the app server with the secret key)
grant execute on function horsegpt.svc_news_claim(int, uuid), horsegpt.svc_news_ingest(uuid, boolean, text, jsonb) to service_role;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table made here has row security on (forced) and nothing for signed-out visitors.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['news_sources', 'news_items', 'news_follows', 'sponsors', 'job_posts', 'job_reports', 'job_contacts',
                           'video_shares', 'service_requests'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from anon', t);
  end loop;
end $$;

-- ===== PART: 20261217050000_horsegpt_wave4_market.sql =====
-- ===========================================================================
-- HorseGPT Wave 4: marketplace, sales and online auctions, stallion directory and breeding additions (2026-12-16)
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox (+ one private storage bucket).
-- Never touches public, fleet_ops, mail, or the registry project (yalls-backend).
-- Contract: web/supabase/wave4/CONTRACT.md section B. Tests: web/supabase/test/rls_wave4.mjs.
--
-- WHAT THIS ADDS (plain English)
--   * Ads (listings) for horses for sale, lease, share or rehome, stallion service, tack, trailers, property and
--     equipment. Drafts are private; active ads are seen by members only. Saved ads and saved searches.
--   * Questions, trial requests, offers and visit requests on an ad. Each one opens (or reuses) a private message
--     thread with the seller and adds a lead to the seller's sales leads (the buyer shows as "Member 1024", never a name).
--   * Seller reviews: only someone who asked about that ad can review; one review per ad; the seller may reply once.
--   * Online auctions (timed sales) with lots, bids, proxy (maximum) bids, a hidden reserve, a 2-minute anti-snipe
--     extension and 60 bids an hour per member. Bids are offers only: HorseGPT takes no money for horses.
--   * Paid "featured ad" orders (7 or 30 days), paid through the existing Stripe test checkout; only the Stripe
--     webhook (service role) marks them paid and sets the ad's featured date.
--   * A stallion directory (members' own stallions that are taking bookings), breeding requests to a stallion,
--     and a breeding board (this season's mares and stallion bookings with due dates and next checks).
--   * Private storage bucket "listings" for ad photos (folder per member; members see photos of active ads only).
--
-- CHANGES TO EXISTING OBJECTS (called out)
--   * horsegpt.breedings: new columns recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents
--     (+ column grants, + a guard trigger that checks the recipient horse and contract can be seen).
--   * horsegpt.system_settings: new row 'featured_ad_prices' (only if missing; billing thread owns the numbers).
--   * pg_cron job "horsegpt-market-tick" every minute (closes ended auction lots, expires old ads), only if pg_cron exists.
--
-- APPLY: in four pieces (see web/supabase/wave4/APPLY_NOTES.md); each piece ends with row security on and anon revoked.
-- UNDO:  web/supabase/undo/UNDO_20261217050000_horsegpt_wave4_market.sql
-- ===========================================================================

-- ===========================================================================
-- PIECE 1 OF 4: helpers, listings, saves, alerts, storage bucket
-- ===========================================================================

-- A member as other members see them on the market: the farm/business page they chose (if it is theirs and
-- visible), else "Member 1024". Never a personal name.
create or replace function horsegpt.member_label(p_user uuid, p_profile uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null else coalesce(
    (select p.name from horsegpt.profiles p
      where p_profile is not null and p.id = p_profile and p.visibility = 'members' and p.hidden_at is null
        and p.kind in ('farm', 'business', 'trainer', 'producer')
        and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
             and m.user_id = p_user and m.status = 'active' and m.role = 'admin'))),
    (select 'Member ' || a.member_no from horsegpt.accounts a where a.user_id = p_user),
    'Member') end;
$$;

-- The page slug that goes with member_label (null when the label is "Member 1024").
create or replace function horsegpt.member_page_slug(p_user uuid, p_profile uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.slug from horsegpt.profiles p
  where horsegpt.is_member() and p_profile is not null and p.id = p_profile and p.visibility = 'members'
    and p.hidden_at is null and p.kind in ('farm', 'business', 'trainer', 'producer')
    and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
         and m.user_id = p_user and m.status = 'active' and m.role = 'admin'));
$$;

create table horsegpt.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  kind text not null check (kind in ('horse_sale', 'horse_lease', 'horse_share', 'rehome', 'stallion_service', 'tack',
    'trailer', 'property', 'equipment')),
  status text not null default 'draft' check (status in ('draft', 'active', 'pending', 'sold', 'withdrawn', 'expired')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 5000),
  price_cents bigint check (price_cents is null or price_cents between 0 and 10000000000),
  price_mode text not null default 'fixed' check (price_mode in ('fixed', 'obo', 'call', 'free', 'auction', 'adoption_fee')),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  breed text check (breed is null or char_length(breed) <= 60),
  sex text check (sex is null or sex in ('mare', 'stallion', 'gelding', 'filly', 'colt', 'unknown')),
  color text check (color is null or char_length(color) <= 40),
  foal_year int check (foal_year is null or foal_year between 1950 and 2100),
  height_hands numeric(3, 1) check (height_hands is null or height_hands between 8 and 20),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 12),
  sire text check (sire is null or char_length(sire) <= 120),
  dam text check (dam is null or char_length(dam) <= 120),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 8000),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 20),
  video_url text check (video_url is null or (video_url ~ '^https://[^ ]+$' and char_length(video_url) <= 500)),
  share_records boolean not null default false,
  featured_until timestamptz,
  views int not null default 0 check (views >= 0),
  expires_at timestamptz not null default now() + interval '60 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index listings_seller_idx on horsegpt.listings (seller_id, created_at desc);
create index listings_profile_idx on horsegpt.listings (profile_id);
create index listings_animal_idx on horsegpt.listings (animal_id);
create index listings_active_idx on horsegpt.listings (kind, created_at desc) where status = 'active';
create index listings_featured_idx on horsegpt.listings (featured_until) where status = 'active' and featured_until is not null;
create index listings_expiry_idx on horsegpt.listings (expires_at) where status = 'active';
create trigger listings_touch before update on horsegpt.listings for each row execute function horsegpt.touch_updated_at();

-- Who may see an ad: active and not expired to members (owner not blocked either way, seller account active);
-- the seller, page admins of the ad's page and HorseGPT admins see all of theirs.
create or replace function horsegpt.can_view_listing(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or (l.status = 'active' and l.expires_at > now() and horsegpt.account_active(l.seller_id)
          and not horsegpt.blocked_either(l.seller_id))));
$$;

-- Is the ad the signed-in member's (seller or admin of the ad's page)?
create or replace function horsegpt.listing_is_mine(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and (l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))));
$$;

-- Guard: sellers cannot set featured_until or views or move an ad to someone else; an active ad needs a title, a kind
-- and a photo (tack and property may go without); photos must sit in the seller's own folder; 20 new ads a day.
create or replace function horsegpt.guard_listing()
returns trigger language plpgsql set search_path = '' as $$
declare v_svc boolean := coalesce(current_setting('horsegpt.allow_listing_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_svc and (new.featured_until is not null or new.views <> 0) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if not v_svc and not horsegpt.is_admin() and (select count(*) from horsegpt.listings l
         where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= 20 then
      raise exception 'HG_RATE_LIMIT: 20 new ads a day; try again tomorrow' using errcode = '54000';
    end if;
    new.expires_at := now() + interval '60 days';
  else
    if not v_svc and (new.featured_until is distinct from old.featured_until or new.views is distinct from old.views) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if new.seller_id is distinct from old.seller_id then
      raise exception 'HG_LISTING_LOCKED: an ad cannot move to another member' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    -- (re)activating starts a fresh 60 days
    if new.status = 'active' and old.status <> 'active' and not v_svc then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if exists (select 1 from jsonb_array_elements(new.photos) e
             where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'path', '') not like new.seller_id::text || '/%'
                or char_length(e ->> 'path') > 300 or char_length(coalesce(e ->> 'alt', '')) > 200) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023';
  end if;
  if new.status = 'active' and (char_length(btrim(new.title)) < 3 or new.kind is null
       or (jsonb_array_length(new.photos) = 0 and new.kind not in ('tack', 'property'))) then
    raise exception 'HG_LISTING_INCOMPLETE: add a title and at least one photo before the ad goes live' using errcode = '22023';
  end if;
  if new.price_mode = 'free' then new.price_cents := null; end if;
  return new;
end $$;
create trigger listings_guard before insert or update on horsegpt.listings
  for each row execute function horsegpt.guard_listing();

create table horsegpt.listing_saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index listing_saves_listing_idx on horsegpt.listing_saves (listing_id);

create table horsegpt.listing_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 4000),
  created_at timestamptz not null default now(),
  last_matched_at timestamptz
);
create index listing_alerts_owner_idx on horsegpt.listing_alerts (owner_id);

-- row security (piece 1)
alter table horsegpt.listings enable row level security;
alter table horsegpt.listings force row level security;
alter table horsegpt.listing_saves enable row level security;
alter table horsegpt.listing_saves force row level security;
alter table horsegpt.listing_alerts enable row level security;
alter table horsegpt.listing_alerts force row level security;

-- (seller and page admins are checked on the row itself so a new ad is visible to its own insert ... returning)
create policy listings_select on horsegpt.listings for select to authenticated
  using (seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id))
    or horsegpt.can_view_listing(id));
create policy listings_insert on horsegpt.listings for insert to authenticated
  with check (seller_id = (select auth.uid()) and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id))
    and (animal_id is null or horsegpt.can_manage_animal(animal_id)));
create policy listings_update on horsegpt.listings for update to authenticated
  using (seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
  with check ((seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
    and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id))
    and (animal_id is null or horsegpt.can_manage_animal(animal_id)));
create policy listings_delete on horsegpt.listings for delete to authenticated
  using (seller_id = (select auth.uid()));

create policy listing_saves_select on horsegpt.listing_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy listing_saves_insert on horsegpt.listing_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.can_view_listing(listing_id));
create policy listing_saves_delete on horsegpt.listing_saves for delete to authenticated
  using (user_id = (select auth.uid()));

create policy listing_alerts_select on horsegpt.listing_alerts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy listing_alerts_insert on horsegpt.listing_alerts for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
    and (select count(*) from horsegpt.listing_alerts a where a.owner_id = (select auth.uid())) < 20);
create policy listing_alerts_update on horsegpt.listing_alerts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy listing_alerts_delete on horsegpt.listing_alerts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- storage: private bucket "listings" (photos only). Folder per member: <user id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listings', 'listings', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- May the signed-in member see this ad photo? Own folder, or the photo belongs to an ad they can see.
create or replace function horsegpt.listing_photo_visible(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
    or exists (select 1 from horsegpt.listings l
               where l.seller_id::text = split_part(p_name, '/', 1)
                 and l.photos @> jsonb_build_array(jsonb_build_object('path', p_name))
                 and horsegpt.can_view_listing(l.id)));
$$;

create policy horsegpt_listings_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_listings_update on storage.objects for update to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_listings_delete on storage.objects for delete to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_listings_select on storage.objects for select to authenticated
  using (bucket_id = 'listings' and horsegpt.listing_photo_visible(name));

-- grants (piece 1). Rows are still decided by row security. anon gets nothing.
revoke all on horsegpt.listings, horsegpt.listing_saves, horsegpt.listing_alerts from public, anon, authenticated;
grant all on horsegpt.listings, horsegpt.listing_saves, horsegpt.listing_alerts to service_role;
grant select, delete on horsegpt.listings to authenticated;
grant insert (profile_id, kind, status, title, description, price_cents, price_mode, animal_id, registry_horse_id, breed, sex,
  color, foal_year, height_hands, disciplines, sire, dam, city, state, details, photos, video_url, share_records)
  on horsegpt.listings to authenticated;
grant update (profile_id, kind, status, title, description, price_cents, price_mode, animal_id, registry_horse_id, breed, sex,
  color, foal_year, height_hands, disciplines, sire, dam, city, state, details, photos, video_url, share_records)
  on horsegpt.listings to authenticated;
grant select, insert (listing_id), delete on horsegpt.listing_saves to authenticated;
grant select, insert (label, filters), update (label, filters, last_matched_at), delete on horsegpt.listing_alerts to authenticated;
revoke all on function horsegpt.member_label(uuid, uuid), horsegpt.member_page_slug(uuid, uuid),
  horsegpt.can_view_listing(uuid), horsegpt.listing_is_mine(uuid), horsegpt.guard_listing(),
  horsegpt.listing_photo_visible(text) from public, anon;
grant execute on function horsegpt.member_label(uuid, uuid), horsegpt.member_page_slug(uuid, uuid),
  horsegpt.can_view_listing(uuid), horsegpt.listing_is_mine(uuid), horsegpt.listing_photo_visible(text) to authenticated;

-- ===========================================================================
-- PIECE 2 OF 4: inquiries, reviews, featured-ad orders and the market functions
-- ===========================================================================

create table horsegpt.listing_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('question', 'trial', 'offer', 'visit')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  offer_cents bigint check (offer_cents is null or offer_cents between 1 and 10000000000),
  status text not null default 'open' check (status in ('open', 'answered', 'accepted', 'declined', 'closed')),
  dm_thread_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listing_inquiries_offer check (kind <> 'offer' or offer_cents is not null)
);
create index listing_inquiries_listing_idx on horsegpt.listing_inquiries (listing_id, created_at desc);
create index listing_inquiries_buyer_idx on horsegpt.listing_inquiries (buyer_id, created_at desc);
create trigger listing_inquiries_touch before update on horsegpt.listing_inquiries
  for each row execute function horsegpt.touch_updated_at();

-- Buyers may only close their own inquiry; sellers move it through answered / accepted / declined / closed.
create or replace function horsegpt.guard_listing_inquiry()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.listing_is_mine(old.listing_id)
     and new.status is distinct from old.status and new.status <> 'closed' then
    raise exception 'HG_INQUIRY_LOCKED: only the seller can answer, accept or decline' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger listing_inquiries_guard before update on horsegpt.listing_inquiries
  for each row execute function horsegpt.guard_listing_inquiry();

create table horsegpt.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users (id) on delete cascade,
  reviewer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid references horsegpt.listings (id) on delete set null,
  rating int not null check (rating between 1 and 5),
  body text check (body is null or char_length(body) <= 1000),
  reply text check (reply is null or char_length(reply) <= 1000),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reviewer_id, listing_id),
  constraint seller_reviews_not_self check (reviewer_id <> seller_id)
);
create index seller_reviews_seller_idx on horsegpt.seller_reviews (seller_id, created_at desc);
create index seller_reviews_listing_idx on horsegpt.seller_reviews (listing_id);

-- May the signed-in member review this seller for this ad? They asked about the ad, and it is that seller's ad.
create or replace function horsegpt.can_review_listing(p_listing uuid, p_seller uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and p_seller <> (select auth.uid()) and exists (
    select 1 from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
    where i.listing_id = p_listing and i.buyer_id = (select auth.uid()) and l.seller_id = p_seller);
$$;

-- Reviewer edits rating and words; the seller writes one reply. Nobody else changes anything.
create or replace function horsegpt.guard_seller_review()
returns trigger language plpgsql set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return new; end if;
  if (new.rating is distinct from old.rating or new.body is distinct from old.body) and v_me <> old.reviewer_id then
    raise exception 'HG_REVIEW_LOCKED: only the reviewer can change a review' using errcode = '42501';
  end if;
  if new.reply is distinct from old.reply then
    if v_me <> old.seller_id then
      raise exception 'HG_REVIEW_LOCKED: only the seller can reply' using errcode = '42501';
    end if;
    if old.reply is not null then
      raise exception 'HG_REVIEW_LOCKED: the seller can reply once' using errcode = '42501';
    end if;
    new.replied_at := now();
  end if;
  new.seller_id := old.seller_id; new.reviewer_id := old.reviewer_id; new.listing_id := old.listing_id;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger seller_reviews_guard before update on horsegpt.seller_reviews
  for each row execute function horsegpt.guard_seller_review();

create table horsegpt.listing_feature_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  days int not null check (days in (7, 30)),
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  stripe_session_id text check (stripe_session_id is null or char_length(stripe_session_id) <= 200),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index listing_feature_orders_listing_idx on horsegpt.listing_feature_orders (listing_id);
create index listing_feature_orders_buyer_idx on horsegpt.listing_feature_orders (buyer_id, created_at desc);
create unique index listing_feature_orders_session on horsegpt.listing_feature_orders (stripe_session_id)
  where stripe_session_id is not null;

-- Featured ad prices in cents. Kinnon 2026-12-16 03:27Z: featured ads are FREE FOR EVERYONE until there is a big
-- base of paid subscribers. Price 0 = featured at once, no checkout. The paid Stripe path stays built but is off:
-- to switch it on later, set nonzero cents here (e.g. {"7":1500,"30":4500}); members in the first month of a paid
-- plan stay free (Kinnon 03:22Z).
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('featured_ad_prices', '{"7": 0, "30": 0}'::jsonb, false, true,
        'Featured ad price in cents by days (7 or 30). 0 = free for everyone (Kinnon, Dec 16). Always free in the first month of a paid plan.')
on conflict (key) do nothing;

-- Lockbox: one view counted per member per ad per day.
create table horsegpt_lockbox.listing_views (
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  viewer_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  primary key (listing_id, viewer_id, day)
);
create index lockbox_listing_views_viewer_idx on horsegpt_lockbox.listing_views (viewer_id);

-- row security (piece 2)
alter table horsegpt.listing_inquiries enable row level security;
alter table horsegpt.listing_inquiries force row level security;
alter table horsegpt.seller_reviews enable row level security;
alter table horsegpt.seller_reviews force row level security;
alter table horsegpt.listing_feature_orders enable row level security;
alter table horsegpt.listing_feature_orders force row level security;
alter table horsegpt_lockbox.listing_views enable row level security;
alter table horsegpt_lockbox.listing_views force row level security;

create policy listing_inquiries_select on horsegpt.listing_inquiries for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id));
create policy listing_inquiries_update on horsegpt.listing_inquiries for update to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id))
  with check (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id));

create policy seller_reviews_select on horsegpt.seller_reviews for select to authenticated
  using (horsegpt.is_member());
create policy seller_reviews_insert on horsegpt.seller_reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid()) and listing_id is not null
    and horsegpt.can_review_listing(listing_id, seller_id));
create policy seller_reviews_update on horsegpt.seller_reviews for update to authenticated
  using (reviewer_id = (select auth.uid()) or seller_id = (select auth.uid()))
  with check (reviewer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy seller_reviews_delete on horsegpt.seller_reviews for delete to authenticated
  using (reviewer_id = (select auth.uid()) or horsegpt.is_admin());

create policy listing_feature_orders_select on horsegpt.listing_feature_orders for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.is_admin());

-- Market search: active ads as cards (max 50 a page). Rows come through row security (members, not blocked).
create or replace function horsegpt.market_search(p_kind text default null, p_q text default null, p_breed text default null,
  p_sex text default null, p_discipline text default null, p_state text default null, p_min_cents bigint default null,
  p_max_cents bigint default null, p_min_age int default null, p_max_age int default null, p_sort text default 'new',
  p_limit int default 24, p_offset int default 0)
returns table (id uuid, kind text, title text, price_cents bigint, price_mode text, breed text, sex text, color text,
  foal_year int, city text, state text, photo_path text, featured boolean, saved boolean, seller_label text,
  created_at timestamptz, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with f as (
    select left(btrim(translate(coalesce(p_q, ''), '%_\', '')), 80) q,
           extract(year from now())::int y
  )
  select l.id, l.kind, l.title, l.price_cents, l.price_mode, l.breed, l.sex, l.color, l.foal_year, l.city, l.state,
         l.photos -> 0 ->> 'path', coalesce(l.featured_until > now(), false),
         exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = (select auth.uid())),
         horsegpt.member_label(l.seller_id, l.profile_id), l.created_at, count(*) over ()
  from horsegpt.listings l, f
  where horsegpt.is_member() and l.status = 'active' and l.expires_at > now()
    and (p_kind is null or l.kind = p_kind
         or (p_kind = 'lease_share' and l.kind in ('horse_lease', 'horse_share')))
    and (f.q = '' or l.title ilike '%' || f.q || '%' or l.description ilike '%' || f.q || '%'
         or l.breed ilike '%' || f.q || '%' or l.sire ilike '%' || f.q || '%' or l.dam ilike '%' || f.q || '%')
    and (p_breed is null or l.breed ilike p_breed)
    and (p_sex is null or l.sex = p_sex)
    and (p_discipline is null or p_discipline = any (l.disciplines))
    and (p_state is null or l.state = upper(p_state))
    and (p_min_cents is null or l.price_cents >= p_min_cents)
    and (p_max_cents is null or l.price_cents <= p_max_cents)
    and (p_min_age is null or l.foal_year <= f.y - p_min_age)
    and (p_max_age is null or l.foal_year >= f.y - p_max_age)
  order by
    case when p_sort = 'featured' or p_sort is null then coalesce(l.featured_until > now(), false) end desc nulls last,
    case when p_sort = 'price_low' then l.price_cents end asc nulls last,
    case when p_sort = 'price_high' then l.price_cents end desc nulls last,
    l.created_at desc, l.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$$;

-- One ad with its seller card and auction lot (if in a live auction). Counts one view per member per day.
create or replace function horsegpt.market_listing(p_id uuid)
returns table (id uuid, seller_id uuid, kind text, status text, title text, description text, price_cents bigint,
  price_mode text, animal_id uuid, registry_horse_id text, breed text, sex text, color text, foal_year int,
  height_hands numeric, disciplines text[], sire text, dam text, city text, state text, details jsonb, photos jsonb,
  video_url text, share_records boolean, featured boolean, views int, expires_at timestamptz, created_at timestamptz,
  updated_at timestamptz, seller_label text, seller_profile_slug text, seller_rating numeric, seller_reviews int,
  is_mine boolean, saved boolean, lot_id uuid, lot_current_cents bigint, lot_ends_at timestamptz, lot_reserve_met boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n int;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.can_view_listing(p_id) then return; end if;
  if not horsegpt.listing_is_mine(p_id) then
    insert into horsegpt_lockbox.listing_views (listing_id, viewer_id) values (p_id, v_me) on conflict do nothing;
    get diagnostics v_n = row_count;
    if v_n > 0 then
      perform set_config('horsegpt.allow_listing_system', 'on', true);
      update horsegpt.listings l set views = l.views + 1 where l.id = p_id;
      perform set_config('horsegpt.allow_listing_system', 'off', true);
    end if;
  end if;
  return query
    select l.id, l.seller_id, l.kind, l.status, l.title, l.description, l.price_cents, l.price_mode, l.animal_id,
           l.registry_horse_id, l.breed, l.sex, l.color, l.foal_year, l.height_hands, l.disciplines, l.sire, l.dam,
           l.city, l.state, l.details, l.photos, l.video_url, l.share_records, coalesce(l.featured_until > now(), false),
           l.views, l.expires_at, l.created_at, l.updated_at,
           horsegpt.member_label(l.seller_id, l.profile_id), horsegpt.member_page_slug(l.seller_id, l.profile_id),
           (select round(avg(r.rating), 1) from horsegpt.seller_reviews r where r.seller_id = l.seller_id),
           (select count(*)::int from horsegpt.seller_reviews r where r.seller_id = l.seller_id),
           horsegpt.listing_is_mine(l.id),
           exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = v_me),
           lot.id, lot.current_cents, lot.ends_at,
           case when lot.id is null then null
                else coalesce(lot.current_cents >= (select r.reserve_cents from horsegpt_lockbox.auction_reserves r
                                                    where r.lot_id = lot.id), lot.bid_count > 0) end
    from horsegpt.listings l
    left join lateral (
      select al.id, al.current_cents, al.ends_at, al.bid_count from horsegpt.auction_lots al
      join horsegpt.auctions a on a.id = al.auction_id
      where al.listing_id = l.id and a.status = 'live' and al.status = 'open'
      order by al.ends_at limit 1) lot on true
    where l.id = p_id;
end $$;

-- Contact a seller: question, trial request, offer or visit. Opens (or reuses) a private thread with the seller,
-- sends the message, and adds a lead to the seller's sales leads (buyer shown as "Member 1024"). 20 a day.
create or replace function horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 messages to sellers a day; try again tomorrow' using errcode = '54000';
  end if;
  v_thread := horsegpt.dm_open(v_l.seller_id);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || E'\n\n' || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, left(v_body, 2000));
  return v_id;
end $$;

-- The seller's leads view: inquiries on my ads (buyer shown by member label, never a name).
create or replace function horsegpt.my_listing_inquiries()
returns table (id uuid, listing_id uuid, listing_title text, buyer_label text, kind text, body text, offer_cents bigint,
  status text, dm_thread_id uuid, created_at timestamptz, lead_id uuid, lead_status text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.listing_id, l.title, horsegpt.member_label(i.buyer_id, null), i.kind, i.body, i.offer_cents, i.status,
         i.dm_thread_id, i.created_at, ld.id, ld.status
  from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
  left join lateral (select sl.id, sl.status from horsegpt.sales_leads sl
                     where sl.listing_ref = i.listing_id and sl.buyer_user_id = i.buyer_id
                     order by sl.created_at desc limit 1) ld on true
  where horsegpt.is_member() and (l.seller_id = (select auth.uid())
        or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))
    and not horsegpt.blocked_by_me(i.buyer_id)
  order by i.created_at desc
  limit 500;
$$;

-- Records a seller chose to share on an active ad (share_records = true): health/vet/hoof/dental care records and
-- uploaded papers for the ad's horse. Titles, kinds and dates only; files themselves stay private.
create or replace function horsegpt.listing_shared_records(p_listing uuid)
returns table (section text, id uuid, kind text, title text, on_date date)
language sql stable security definer set search_path = '' as $$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member()
      and (li.status = 'active' and li.expires_at > now() or li.seller_id = (select auth.uid()))
  )
  (select 'health'::text, c.id, c.kind, coalesce(c.title, c.kind), c.occurred_on
     from horsegpt.care_records c join l on l.animal_id = c.animal_id
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding')
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
    order by u.created_at desc limit 200);
$$;
revoke all on function horsegpt.listing_shared_records(uuid) from public, anon;
grant execute on function horsegpt.listing_shared_records(uuid) to authenticated;

-- Start a featured-ad order (7 or 30 days). The app then calls the stripe-checkout edge function (kind 'featured_ad').
create or replace function horsegpt.feature_listing_start(p_listing uuid, p_days int)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_amount bigint; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'HG_BAD_DAYS: pick 7 or 30 days' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.listings l where l.id = p_listing and l.seller_id = v_me
                 and l.status = 'active' and l.expires_at > now()) then
    raise exception 'HG_NOT_FOUND: only your own live ad can be featured' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_feature_orders o where o.buyer_id = v_me
      and o.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_RATE_LIMIT: 10 orders a day; try again tomorrow' using errcode = '54000';
  end if;
  v_amount := coalesce((horsegpt.setting('featured_ad_prices') ->> p_days::text)::bigint,
                       0);  -- no setting = free (Kinnon 03:27Z)
  -- Free in the first month of a paid subscription: a trialing/active plan whose first start is under 30 days ago.
  if exists (select 1 from horsegpt.subscriptions s
             where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status in ('trialing', 'active'))
     and (select min(s.created_at) from horsegpt.subscriptions s
          where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status not in ('incomplete', 'incomplete_expired'))
         > now() - interval '30 days' then
    v_amount := 0;
  end if;
  insert into horsegpt.listing_feature_orders (listing_id, buyer_id, days, amount_cents)
  values (p_listing, v_me, p_days, v_amount) returning id into v_id;
  if v_amount = 0 then perform horsegpt.svc_feature_order_paid(v_id, null); end if; -- free: featured now
  return v_id;
end $$;

-- Service role only (the Stripe webhook): mark an order paid and feature the ad. Repeats do nothing.
create or replace function horsegpt.svc_feature_order_paid(p_order uuid, p_stripe_session_id text default null)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare v_o horsegpt.listing_feature_orders%rowtype; v_until timestamptz;
begin
  select * into v_o from horsegpt.listing_feature_orders o where o.id = p_order for update;
  if not found then raise exception 'HG_NOT_FOUND: no such order' using errcode = '22023'; end if;
  if v_o.status = 'paid' then
    return (select l.featured_until from horsegpt.listings l where l.id = v_o.listing_id);
  end if;
  update horsegpt.listing_feature_orders set status = 'paid', paid_at = now(),
         stripe_session_id = coalesce(p_stripe_session_id, stripe_session_id) where id = p_order;
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings set featured_until = greatest(coalesce(featured_until, now()), now()) + make_interval(days => v_o.days)
   where id = v_o.listing_id returning featured_until into v_until;
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  return v_until;
end $$;

-- grants (piece 2). anon gets nothing.
revoke all on horsegpt.listing_inquiries, horsegpt.seller_reviews, horsegpt.listing_feature_orders from public, anon, authenticated;
revoke all on horsegpt_lockbox.listing_views from public, anon, authenticated;
grant all on horsegpt.listing_inquiries, horsegpt.seller_reviews, horsegpt.listing_feature_orders to service_role;
grant select, update (status) on horsegpt.listing_inquiries to authenticated;
grant select, insert (seller_id, listing_id, rating, body), update (rating, body, reply), delete
  on horsegpt.seller_reviews to authenticated;
grant select on horsegpt.listing_feature_orders to authenticated;
revoke all on function horsegpt.guard_listing_inquiry(), horsegpt.can_review_listing(uuid, uuid), horsegpt.guard_seller_review(),
  horsegpt.market_search(text, text, text, text, text, text, bigint, bigint, int, int, text, int, int),
  horsegpt.market_listing(uuid), horsegpt.listing_contact(uuid, text, text, bigint), horsegpt.my_listing_inquiries(),
  horsegpt.feature_listing_start(uuid, int), horsegpt.svc_feature_order_paid(uuid, text) from public, anon;
grant execute on function horsegpt.can_review_listing(uuid, uuid),
  horsegpt.market_search(text, text, text, text, text, text, bigint, bigint, int, int, text, int, int),
  horsegpt.market_listing(uuid), horsegpt.listing_contact(uuid, text, text, bigint), horsegpt.my_listing_inquiries(),
  horsegpt.feature_listing_start(uuid, int) to authenticated;
revoke all on function horsegpt.svc_feature_order_paid(uuid, text) from authenticated;
grant execute on function horsegpt.svc_feature_order_paid(uuid, text) to service_role;

-- ===========================================================================
-- PIECE 3 OF 4: online auctions (lots, hidden reserve, bids, proxy bids, anti-snipe)
-- ===========================================================================

create table horsegpt.auctions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 5000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'closed', 'cancelled')),
  terms text check (terms is null or char_length(terms) <= 5000),
  buyer_premium_pct numeric(4, 2) not null default 0 check (buyer_premium_pct between 0 and 25),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint auctions_dates check (ends_at > starts_at and ends_at <= starts_at + interval '60 days')
);
create index auctions_host_idx on horsegpt.auctions (host_id);
create index auctions_profile_idx on horsegpt.auctions (profile_id);
create index auctions_live_idx on horsegpt.auctions (starts_at) where status = 'live';
create trigger auctions_touch before update on horsegpt.auctions for each row execute function horsegpt.touch_updated_at();

create table horsegpt.auction_lots (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references horsegpt.auctions (id) on delete cascade,
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  lot_no int not null check (lot_no between 1 and 9999),
  opening_cents bigint not null check (opening_cents between 0 and 10000000000),
  increment_cents bigint not null default 10000 check (increment_cents between 100 and 100000000),
  ends_at timestamptz not null,
  current_cents bigint check (current_cents is null or current_cents >= 0),
  bid_count int not null default 0 check (bid_count >= 0),
  status text not null default 'open' check (status in ('open', 'sold', 'passed', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (auction_id, lot_no),
  unique (auction_id, listing_id)
);
create index auction_lots_listing_idx on horsegpt.auction_lots (listing_id);
create index auction_lots_due_idx on horsegpt.auction_lots (ends_at) where status = 'open';

-- Lockbox: the reserve (members only learn reserve_met), the current leader and their maximum, bidder numbers.
create table horsegpt_lockbox.auction_reserves (
  lot_id uuid primary key references horsegpt.auction_lots (id) on delete cascade,
  reserve_cents bigint not null check (reserve_cents between 0 and 10000000000)
);
create table horsegpt_lockbox.auction_leaders (
  lot_id uuid primary key references horsegpt.auction_lots (id) on delete cascade,
  bidder_id uuid not null references auth.users (id) on delete cascade,
  max_cents bigint not null
);
create index lockbox_auction_leaders_bidder_idx on horsegpt_lockbox.auction_leaders (bidder_id);
create table horsegpt_lockbox.auction_bidders (
  auction_id uuid not null references horsegpt.auctions (id) on delete cascade,
  bidder_id uuid not null references auth.users (id) on delete cascade,
  bidder_no int not null,
  primary key (auction_id, bidder_id),
  unique (auction_id, bidder_no)
);
create index lockbox_auction_bidders_bidder_idx on horsegpt_lockbox.auction_bidders (bidder_id);

create table horsegpt.auction_bids (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references horsegpt.auction_lots (id) on delete cascade,
  bidder_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bidder_no int not null,
  amount_cents bigint not null check (amount_cents between 0 and 10000000000),
  max_cents bigint check (max_cents is null or max_cents between 0 and 10000000000),
  is_proxy boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index auction_bids_lot_idx on horsegpt.auction_bids (lot_id, created_at desc);
create index auction_bids_bidder_idx on horsegpt.auction_bids (bidder_id, created_at desc);

create or replace function horsegpt.can_view_auction(p_auction uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.auctions a
    where a.id = p_auction and horsegpt.is_member() and (
      a.host_id = (select auth.uid())
      or (a.profile_id is not null and horsegpt.is_team_admin(a.profile_id))
      or horsegpt.is_admin()
      or (a.status in ('live', 'closed') and horsegpt.account_active(a.host_id) and not horsegpt.blocked_either(a.host_id))));
$$;

create or replace function horsegpt.is_auction_host(p_auction uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.auctions a where a.id = p_auction
      and (a.host_id = (select auth.uid()) or (a.profile_id is not null and horsegpt.is_team_admin(a.profile_id))));
$$;

-- Guard on lots: price, count and the sold/passed result move only through place_bid and the closing job.
-- The host may withdraw a lot, and may change its terms only before the first bid.
create or replace function horsegpt.guard_auction_lot()
returns trigger language plpgsql set search_path = '' as $$
declare v_sys boolean := coalesce(current_setting('horsegpt.allow_auction_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_sys and (new.current_cents is not null or new.bid_count <> 0 or new.status <> 'open') then
      raise exception 'HG_LOT_LOCKED: price and bids are set by bidding' using errcode = '42501';
    end if;
    return new;
  end if;
  if v_sys then return new; end if;
  if new.current_cents is distinct from old.current_cents or new.bid_count is distinct from old.bid_count
     or new.auction_id is distinct from old.auction_id
     or (new.status is distinct from old.status and new.status <> 'withdrawn') then
    raise exception 'HG_LOT_LOCKED: price and bids are set by bidding' using errcode = '42501';
  end if;
  if old.bid_count > 0 and (new.opening_cents is distinct from old.opening_cents
       or new.increment_cents is distinct from old.increment_cents or new.ends_at is distinct from old.ends_at
       or new.listing_id is distinct from old.listing_id) then
    raise exception 'HG_LOT_LOCKED: a lot with bids cannot change its terms' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger auction_lots_guard before insert or update on horsegpt.auction_lots
  for each row execute function horsegpt.guard_auction_lot();

-- Guard on auctions: hosts cannot reopen a closed or cancelled sale, or move the host.
create or replace function horsegpt.guard_auction()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or coalesce(current_setting('horsegpt.allow_auction_system', true), 'off') = 'on' then
    return new;
  end if;
  if new.host_id is distinct from old.host_id then
    raise exception 'HG_AUCTION_LOCKED: the host cannot change' using errcode = '42501';
  end if;
  if old.status in ('closed', 'cancelled') and new.status is distinct from old.status then
    raise exception 'HG_AUCTION_LOCKED: a finished sale cannot reopen' using errcode = '42501';
  end if;
  if new.status = 'closed' and old.status <> 'closed' then
    raise exception 'HG_AUCTION_LOCKED: sales close by themselves when the last lot ends' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger auctions_guard before update on horsegpt.auctions
  for each row execute function horsegpt.guard_auction();

-- row security (piece 3)
do $$ declare t text; begin
  foreach t in array array['auctions', 'auction_lots', 'auction_bids'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
  end loop;
  foreach t in array array['auction_reserves', 'auction_leaders', 'auction_bidders'] loop
    execute format('alter table horsegpt_lockbox.%I enable row level security', t);
    execute format('alter table horsegpt_lockbox.%I force row level security', t);
  end loop;
end $$;

create policy auctions_select on horsegpt.auctions for select to authenticated
  using (host_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id))
    or horsegpt.can_view_auction(id));
create policy auctions_insert on horsegpt.auctions for insert to authenticated
  with check (host_id = (select auth.uid()) and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id)) and status in ('draft', 'live'));
create policy auctions_update on horsegpt.auctions for update to authenticated
  using (horsegpt.is_auction_host(id))
  with check (horsegpt.is_auction_host(id) and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy auctions_delete on horsegpt.auctions for delete to authenticated
  using (host_id = (select auth.uid()) and status = 'draft');

create policy auction_lots_select on horsegpt.auction_lots for select to authenticated
  using (horsegpt.can_view_auction(auction_id));
create policy auction_lots_insert on horsegpt.auction_lots for insert to authenticated
  with check (horsegpt.is_auction_host(auction_id)
    and exists (select 1 from horsegpt.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));
create policy auction_lots_update on horsegpt.auction_lots for update to authenticated
  using (horsegpt.is_auction_host(auction_id))
  with check (horsegpt.is_auction_host(auction_id)
    and exists (select 1 from horsegpt.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));
create policy auction_lots_delete on horsegpt.auction_lots for delete to authenticated
  using (horsegpt.is_auction_host(auction_id) and bid_count = 0);

-- Bids: a bidder sees their own; the host sees every bid on their lots (as "Bidder 3": bidder_id and max are not granted).
create policy auction_bids_select on horsegpt.auction_bids for select to authenticated
  using (bidder_id = (select auth.uid())
    or exists (select 1 from horsegpt.auction_lots l where l.id = lot_id and horsegpt.is_auction_host(l.auction_id)));

-- Host sets or clears a lot's hidden reserve.
create or replace function horsegpt.auction_lot_set_reserve(p_lot uuid, p_reserve_cents bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_auction uuid; v_bids int;
begin
  select l.auction_id, l.bid_count into v_auction, v_bids from horsegpt.auction_lots l where l.id = p_lot;
  if v_auction is null or not horsegpt.is_auction_host(v_auction) then
    raise exception 'HG_NOT_FOUND: not your lot' using errcode = '42501';
  end if;
  if v_bids > 0 then raise exception 'HG_LOT_LOCKED: the reserve cannot change after the first bid' using errcode = '42501'; end if;
  if p_reserve_cents is null then
    delete from horsegpt_lockbox.auction_reserves where lot_id = p_lot;
  elsif p_reserve_cents < 0 or p_reserve_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT' using errcode = '22023';
  else
    insert into horsegpt_lockbox.auction_reserves (lot_id, reserve_cents) values (p_lot, p_reserve_cents)
    on conflict (lot_id) do update set reserve_cents = excluded.reserve_cents;
  end if;
end $$;

-- Place a bid (an offer: no money moves in HorseGPT). Race-safe: the lot row is locked first.
-- Rules: lot open and before its end; amount >= opening (first bid) or current + increment; not the host or seller;
-- 60 bids an hour; a bid in the last 2 minutes pushes the end to now + 2 minutes; proxy maximums bid for you.
create or replace function horsegpt.place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint default null)
returns table (current_cents bigint, you_lead boolean, ends_at timestamptz, reserve_met boolean, bid_count int)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_lot horsegpt.auction_lots%rowtype; v_a horsegpt.auctions%rowtype; v_seller uuid;
  v_lead horsegpt_lockbox.auction_leaders%rowtype; v_max bigint; v_min bigint; v_new bigint; v_no int; v_lead_no int;
  v_added int := 0; v_reserve bigint; v_outbid uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_lot from horsegpt.auction_lots l where l.id = p_lot for update;
  if not found then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select * into v_a from horsegpt.auctions a where a.id = v_lot.auction_id;
  if not horsegpt.can_view_auction(v_a.id) then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select l.seller_id into v_seller from horsegpt.listings l where l.id = v_lot.listing_id;
  if v_a.host_id = v_me or v_seller = v_me or horsegpt.is_auction_host(v_a.id) then
    raise exception 'HG_OWN_LOT: you cannot bid on your own lot' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_a.host_id) or horsegpt.blocked_either(v_seller) then
    raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023';
  end if;
  if v_a.status <> 'live' or now() < v_a.starts_at then
    raise exception 'HG_AUCTION_NOT_OPEN: bidding has not started' using errcode = '22023';
  end if;
  if v_lot.status <> 'open' or now() >= v_lot.ends_at then
    raise exception 'HG_LOT_CLOSED: bidding on this lot has ended' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.auction_bids b where b.bidder_id = v_me and not b.is_proxy
      and b.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'HG_RATE_LIMIT: 60 bids an hour; try again soon' using errcode = '54000';
  end if;
  v_min := case when v_lot.bid_count = 0 then v_lot.opening_cents else v_lot.current_cents + v_lot.increment_cents end;
  if p_amount_cents is null or p_amount_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT: enter a bid' using errcode = '22023';
  end if;
  v_max := greatest(coalesce(p_max_cents, p_amount_cents), p_amount_cents);
  if v_max > 10000000000 then raise exception 'HG_BAD_AMOUNT: that maximum is too high' using errcode = '22023'; end if;

  -- bidder numbers per sale ("Bidder 3"); one lock per sale so numbers never repeat
  perform pg_advisory_xact_lock(hashtextextended('horsegpt.auction.' || v_a.id::text, 0));
  select b.bidder_no into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id and b.bidder_id = v_me;
  if v_no is null then
    select coalesce(max(b.bidder_no), 0) + 1 into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id;
    insert into horsegpt_lockbox.auction_bidders (auction_id, bidder_id, bidder_no) values (v_a.id, v_me, v_no);
  end if;

  select * into v_lead from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot;
  if found and v_lead.bidder_id = v_me then
    -- already winning: only the maximum can go up (the price does not rise against yourself)
    if v_max <= v_lead.max_cents then
      raise exception 'HG_BID_TOO_LOW: you already lead with a higher maximum' using errcode = '22023';
    end if;
    update horsegpt_lockbox.auction_leaders set max_cents = v_max where lot_id = p_lot;
    insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents, is_proxy)
    values (p_lot, v_me, v_no, v_lot.current_cents, v_max, true);
    v_new := v_lot.current_cents;
  else
    if p_amount_cents < v_min then
      raise exception 'HG_BID_TOO_LOW: the lowest bid now is %', v_min using errcode = '22023';
    end if;
    if not found then
      v_new := p_amount_cents;
      insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
      values (p_lot, v_me, v_no, v_new, v_max);
      v_added := 1;
      insert into horsegpt_lockbox.auction_leaders (lot_id, bidder_id, max_cents) values (p_lot, v_me, v_max);
    else
      select b.bidder_no into v_lead_no from horsegpt_lockbox.auction_bidders b
       where b.auction_id = v_a.id and b.bidder_id = v_lead.bidder_id;
      if v_max > v_lead.max_cents then
        -- the old leader's proxy bids up to their maximum, then this bid takes the lead one step above it
        if v_lead.max_cents > v_lot.current_cents then
          insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
          values (p_lot, v_lead.bidder_id, v_lead_no, v_lead.max_cents, true);
          v_added := v_added + 1;
        end if;
        v_new := greatest(p_amount_cents, least(v_max, v_lead.max_cents + v_lot.increment_cents));
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, v_new, v_max);
        v_added := v_added + 1;
        v_outbid := v_lead.bidder_id;
        update horsegpt_lockbox.auction_leaders set bidder_id = v_me, max_cents = v_max where lot_id = p_lot;
      else
        -- the leader's maximum covers this bid: their proxy answers (ties go to the earlier bidder)
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, p_amount_cents, v_max);
        v_added := v_added + 1;
        v_new := least(v_lead.max_cents, v_max + v_lot.increment_cents);
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
        values (p_lot, v_lead.bidder_id, v_lead_no, v_new, true);
        v_added := v_added + 1;
      end if;
    end if;
  end if;

  -- a hidden reserve: once the leader's maximum reaches it, the price jumps to the reserve (as at a live sale)
  select r.reserve_cents into v_reserve from horsegpt_lockbox.auction_reserves r where r.lot_id = p_lot;
  if v_reserve is not null and v_new < v_reserve
     and (select ld.max_cents from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot) >= v_reserve then
    v_new := v_reserve;
  end if;

  perform set_config('horsegpt.allow_auction_system', 'on', true);
  update horsegpt.auction_lots l
     set current_cents = v_new, bid_count = l.bid_count + v_added,
         ends_at = case when l.ends_at - now() < interval '2 minutes' then now() + interval '2 minutes' else l.ends_at end
   where l.id = p_lot
  returning * into v_lot;
  if v_lot.ends_at > v_a.ends_at then
    update horsegpt.auctions set ends_at = v_lot.ends_at where id = v_a.id;
  end if;
  perform set_config('horsegpt.allow_auction_system', 'off', true);

  if v_outbid is not null then
    perform horsegpt.notify(v_outbid, 'messages', 'auction_outbid', 'You were outbid', v_a.title,
                            '/auctions/' || v_a.id, null, 'auction_lot', p_lot);
  end if;
  return query select v_lot.current_cents,
    (select ld.bidder_id = v_me from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot),
    v_lot.ends_at, v_reserve is null or v_lot.current_cents >= v_reserve, v_lot.bid_count;
end $$;

-- A sale's lots for the signed-in member: price, count, end, reserve met, whether you lead and your maximum.
create or replace function horsegpt.auction_lots_view(p_auction uuid)
returns table (lot_id uuid, lot_no int, listing_id uuid, title text, photo_path text, opening_cents bigint,
  increment_cents bigint, current_cents bigint, bid_count int, ends_at timestamptz, status text, reserve_met boolean,
  you_lead boolean, your_max_cents bigint, has_reserve boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.lot_no, l.listing_id, li.title, li.photos -> 0 ->> 'path', l.opening_cents, l.increment_cents,
         l.current_cents, l.bid_count, l.ends_at, l.status,
         case when r.reserve_cents is null then true else coalesce(l.current_cents >= r.reserve_cents, false) end,
         coalesce(ld.bidder_id = (select auth.uid()), false),
         (select max(b.max_cents) from horsegpt.auction_bids b where b.lot_id = l.id and b.bidder_id = (select auth.uid())),
         r.reserve_cents is not null
  from horsegpt.auction_lots l
  join horsegpt.listings li on li.id = l.listing_id
  left join horsegpt_lockbox.auction_reserves r on r.lot_id = l.id
  left join horsegpt_lockbox.auction_leaders ld on ld.lot_id = l.id
  where l.auction_id = p_auction and horsegpt.can_view_auction(p_auction)
  order by l.lot_no
  limit 500;
$$;

-- Every minute: close ended lots (sold when there are bids and the reserve is met, else passed), close sales whose lots
-- are all done, and expire ads past their date. Tells the winner and the host.
create or replace function horsegpt.market_tick()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_n int := 0; v_sold boolean;
begin
  perform set_config('horsegpt.allow_auction_system', 'on', true);
  for r in select l.id, l.auction_id, l.current_cents, l.bid_count, a.host_id, a.title,
                  (select rs.reserve_cents from horsegpt_lockbox.auction_reserves rs where rs.lot_id = l.id) reserve,
                  (select ld.bidder_id from horsegpt_lockbox.auction_leaders ld where ld.lot_id = l.id) leader
           from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
           where l.status = 'open' and l.ends_at <= now() and a.status = 'live'
           for update of l skip locked loop
    v_sold := r.bid_count > 0 and (r.reserve is null or r.current_cents >= r.reserve);
    update horsegpt.auction_lots set status = case when v_sold then 'sold' else 'passed' end where id = r.id;
    if v_sold and r.leader is not null then
      perform horsegpt.notify(r.leader, 'messages', 'auction_won', 'You won a lot', r.title || '. Contact the seller to pay; HorseGPT doesn''t take payment.',
                              '/auctions/' || r.auction_id, null, 'auction_lot', r.id);
    end if;
    perform horsegpt.notify(r.host_id, 'messages', 'auction_lot_closed', case when v_sold then 'A lot sold' else 'A lot passed' end,
                            r.title, '/auctions/' || r.auction_id, null, 'auction_lot', r.id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.auctions a set status = 'closed'
   where a.status = 'live' and a.ends_at <= now()
     and not exists (select 1 from horsegpt.auction_lots l where l.auction_id = a.id and l.status = 'open');
  perform set_config('horsegpt.allow_auction_system', 'off', true);
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings set status = 'expired' where status = 'active' and expires_at <= now();
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  return v_n;
end $$;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-market-tick';
    perform cron.schedule('horsegpt-market-tick', '* * * * *', 'select horsegpt.market_tick()');
  end if;
end $$;

-- grants (piece 3). anon gets nothing; bidder_id and max_cents are never granted.
revoke all on horsegpt.auctions, horsegpt.auction_lots, horsegpt.auction_bids from public, anon, authenticated;
revoke all on horsegpt_lockbox.auction_reserves, horsegpt_lockbox.auction_leaders, horsegpt_lockbox.auction_bidders
  from public, anon, authenticated;
grant all on horsegpt.auctions, horsegpt.auction_lots, horsegpt.auction_bids to service_role;
grant select, delete on horsegpt.auctions to authenticated;
grant insert (profile_id, title, description, starts_at, ends_at, status, terms, buyer_premium_pct),
  update (profile_id, title, description, starts_at, ends_at, status, terms, buyer_premium_pct) on horsegpt.auctions to authenticated;
grant select, delete on horsegpt.auction_lots to authenticated;
grant insert (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at),
  update (listing_id, lot_no, opening_cents, increment_cents, ends_at, status) on horsegpt.auction_lots to authenticated;
grant select (id, lot_id, bidder_no, amount_cents, is_proxy, created_at) on horsegpt.auction_bids to authenticated;
revoke all on function horsegpt.can_view_auction(uuid), horsegpt.is_auction_host(uuid), horsegpt.guard_auction_lot(),
  horsegpt.guard_auction(), horsegpt.auction_lot_set_reserve(uuid, bigint), horsegpt.place_bid(uuid, bigint, bigint),
  horsegpt.auction_lots_view(uuid), horsegpt.market_tick() from public, anon;
grant execute on function horsegpt.can_view_auction(uuid), horsegpt.is_auction_host(uuid),
  horsegpt.auction_lot_set_reserve(uuid, bigint), horsegpt.place_bid(uuid, bigint, bigint),
  horsegpt.auction_lots_view(uuid) to authenticated;
revoke all on function horsegpt.market_tick() from authenticated;
grant execute on function horsegpt.market_tick() to service_role;

-- ===========================================================================
-- PIECE 4 OF 4: breeding additions, stallion directory, booking requests, breeding board
-- ===========================================================================

alter table horsegpt.breedings
  add column recipient_name text check (recipient_name is null or char_length(recipient_name) <= 120),
  add column recipient_animal_id uuid references horsegpt.animals (id) on delete set null,
  add column contract_id uuid references horsegpt.client_contracts (id) on delete set null,
  add column fee_cents bigint check (fee_cents is null or fee_cents between 0 and 10000000000),
  add column fee_paid_cents bigint check (fee_paid_cents is null or fee_paid_cents between 0 and 10000000000);
create index breedings_recipient_idx on horsegpt.breedings (recipient_animal_id);
create index breedings_contract_idx on horsegpt.breedings (contract_id);

-- The recipient mare must be a horse you can see; the contract one you are party to.
create or replace function horsegpt.guard_breeding_links()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.recipient_animal_id is not null and new.recipient_animal_id is distinct from
       (case when tg_op = 'UPDATE' then old.recipient_animal_id end)
     and not horsegpt.can_view_animal(new.recipient_animal_id) then
    raise exception 'HG_NOT_FOUND: recipient mare not found' using errcode = '42501';
  end if;
  if new.contract_id is not null and new.contract_id is distinct from (case when tg_op = 'UPDATE' then old.contract_id end)
     and not horsegpt.breeding_contract_ok(new.contract_id) then
    raise exception 'HG_NOT_FOUND: contract not found' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function horsegpt.breeding_contract_ok(p_contract uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.client_contracts c where c.id = p_contract
      and (c.client_user_id = (select auth.uid()) or c.created_by = (select auth.uid()) or horsegpt.barn_can(c.barn_id, 'manage')));
$$;
create trigger breedings_links_guard before insert or update on horsegpt.breedings
  for each row execute function horsegpt.guard_breeding_links();

-- Members' own stallions standing at stud and taking bookings (no booking contact, owner or personal data). Max 50.
create or replace function horsegpt.stallion_directory(p_q text default null, p_method text default null,
  p_state text default null, p_limit int default 24)
returns table (animal_id uuid, name text, breed text, color text, foal_year int, fee_cents bigint, fee_year int,
  methods text[], incentives text[], station_name text, state text, standing_profile_slug text, registry_ref text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.breed, a.color, a.foal_year, sd.fee_cents, sd.fee_year, sd.methods, sd.incentives,
         sd.station_name, coalesce(sp.state, fp.state),
         case when sp.visibility = 'members' and sp.hidden_at is null then sp.slug end,
         a.registry_ref
  from horsegpt.stallion_details sd
  join horsegpt.animals a on a.id = sd.animal_id
  left join horsegpt.profiles sp on sp.id = sd.standing_at_profile_id
  left join horsegpt.profiles fp on fp.id = a.farm_id and fp.visibility = 'members' and fp.hidden_at is null
  where horsegpt.is_member() and sd.accepting_bookings
    and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id)
    and (coalesce(btrim(p_q), '') = '' or a.name ilike '%' || left(btrim(translate(p_q, '%_\', '')), 80) || '%')
    and (p_method is null or p_method = any (sd.methods))
    and (p_state is null or coalesce(sp.state, fp.state) = upper(p_state))
  order by a.name, a.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50);
$$;

-- Ask to book a mare to a member's stallion. Makes a 'booked' breeding the stallion side sees, and tells them. 20 a day.
create or replace function horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid default null,
  p_mare_name text default null, p_mare_registry_id text default null, p_method text default null,
  p_season_year int default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods into v_owner, v_name, v_methods
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 booking requests a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by)
  values (coalesce(p_season_year, extract(year from now())::int), p_mare_animal,
          nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_me)
  returning id into v_id;
  perform horsegpt.notify(v_owner, 'messages', 'breeding_request', 'New breeding request for ' || v_name,
                          coalesce(v_mare, 'A mare'), '/breeding/stallion/' || p_stallion, v_me, 'breeding', v_id);
  return v_id;
end $$;

-- My breedings this season (mare side and stallion side): due date countdown, last and next check, foal.
-- Rows come through row security on breedings, horses and care records.
create or replace function horsegpt.breeding_board(p_season_year int default null)
returns table (id uuid, side text, season_year int, mare_animal_id uuid, mare_name text, stallion_animal_id uuid,
  stallion_name text, method text, status text, last_bred_on date, due_on date, days_to_due int, last_check_on date,
  last_check_kind text, next_check_due date, recipient_name text, fee_cents bigint, fee_paid_cents bigint,
  contract_id uuid, foaled_on date, foal_animal_id uuid, foal_sex text, foal_color text)
language sql stable security invoker set search_path = '' as $$
  select b.id,
         case when b.mare_animal_id is not null and horsegpt.can_edit_animal(b.mare_animal_id) then 'mare'
              when b.stallion_animal_id is not null and (horsegpt.can_edit_animal(b.stallion_animal_id)
                   or horsegpt.has_animal_tie(b.stallion_animal_id, array['stallion_manager', 'standing_location'])) then 'stallion'
              else 'mare' end,
         b.season_year, b.mare_animal_id, coalesce(m.name, b.mare_name), b.stallion_animal_id, coalesce(s.name, b.stallion_name),
         b.method, b.status, lb.d,
         coalesce(b.due_on, lb.d + 340),
         (coalesce(b.due_on, lb.d + 340) - current_date)::int,
         chk.occurred_on, chk.kind, chk.next_due_on,
         b.recipient_name, b.fee_cents, b.fee_paid_cents, b.contract_id, b.foaled_on, b.foal_animal_id, b.foal_sex, b.foal_color
  from horsegpt.breedings b
  left join horsegpt.animals m on m.id = b.mare_animal_id
  left join horsegpt.animals s on s.id = b.stallion_animal_id
  left join lateral (select max(x) d from unnest(b.bred_dates) x) lb on true
  left join lateral (
    select r.occurred_on, r.kind, r.next_due_on from horsegpt.care_records r
    where r.animal_id = coalesce(b.recipient_animal_id, b.mare_animal_id) and r.area_code = 'breeding'
      and r.kind in ('ultrasound', 'pregnancy_check', 'heat_cycle', 'breeding')
      and r.occurred_on >= make_date(b.season_year - 1, 1, 1)
    order by r.occurred_on desc limit 1) chk on true
  where horsegpt.is_member() and b.season_year = coalesce(p_season_year, extract(year from now())::int)
    and b.status <> 'cancelled'
  order by coalesce(b.due_on, lb.d + 340) nulls last, b.created_at
  limit 500;
$$;

-- grants (piece 4). anon gets nothing.
revoke all on horsegpt.breedings from anon;
grant insert (recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents),
  update (recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents) on horsegpt.breedings to authenticated;
revoke all on function horsegpt.guard_breeding_links(), horsegpt.breeding_contract_ok(uuid),
  horsegpt.stallion_directory(text, text, text, int),
  horsegpt.stallion_booking_request(uuid, uuid, text, text, text, int, text), horsegpt.breeding_board(int) from public, anon;
grant execute on function horsegpt.breeding_contract_ok(uuid), horsegpt.stallion_directory(text, text, text, int),
  horsegpt.stallion_booking_request(uuid, uuid, text, text, text, int, text), horsegpt.breeding_board(int) to authenticated;

-- ===== PART: 20261217070000_horsegpt_wave6_fixes.sql =====
-- Wave 6 fixes (job F, Dec 16): (1) the two web-address checks used {3,300} and {3,500}, which Postgres rejects
-- at insert time (repeat limit 255); (2) people a ride is shared with can play its video (training_logs read rules decide).
-- UNDO:
--   alter table horsegpt.travel_stops drop constraint travel_stops_website_check,
--     add constraint travel_stops_website_check check (website is null or website ~ '^https://[^ ]{3,300}$');
--   alter table horsegpt.barn_cameras drop constraint barn_cameras_stream_url_check,
--     add constraint barn_cameras_stream_url_check check (stream_url ~ '^https://[^ ]{3,500}$');
--   alter policy horsegpt_records_select on storage.objects using (bucket_id = 'records' and
--     (((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member()) or horsegpt.can_see_record_file(name)));
alter table horsegpt.travel_stops drop constraint if exists travel_stops_website_check,
  add constraint travel_stops_website_check
  check (website is null or (website ~ '^https://[^ ]+$' and char_length(website) between 11 and 308));
alter table horsegpt.barn_cameras drop constraint if exists barn_cameras_stream_url_check,
  add constraint barn_cameras_stream_url_check
  check (stream_url ~ '^https://[^ ]+$' and char_length(stream_url) between 11 and 508);
alter policy horsegpt_records_select on storage.objects using (bucket_id = 'records' and (
  ((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member())
  or horsegpt.can_see_record_file(name)
  or exists (select 1 from horsegpt.training_logs l where l.video_path = name)));

-- ===== PART: 20261217080000_horsegpt_free_app_ai_plans.sql =====
-- HorseGPT: every app feature free on every plan; paid plans only raise AI use (Kinnon, 2026-12-16 03:19 UTC).
-- Also: members can opt out of their uploads and entries being used to improve HorseGPT's AI.
--
-- NOT APPLIED. Apply only through the backend thread, after a backup from today is shown and Kinnon says yes.
-- Touches only schema horsegpt (HorseGPT APP project). Nothing is deleted; existing rows are updated in place.
--
-- What it changes:
--   1. horsegpt.features.grp may also be 'ai', 'app' or 'storage'. Every feature gets a group.
--   2. Every app feature (records, results, barn care, calendar, directory, marketplace, social, messages,
--      uploads, exports, invites, breeding, sales, projects, history, sharing, registry) is included on every plan.
--   3. AI limits per plan go in plan_features.limit_value (per day unless the feature name says a month;
--      null on an included AI feature = no separate limit beyond the daily question cap).
--   4. Storage allowance per plan (GB), approved by Kinnon 2026-12-16 03:38 UTC: 5 / 25 / 100 / 500 / 1000 / 100 a seat.
--   5. horsegpt.accounts.ai_training_opt_out (default false) + when it changed; members can update it.
--      horsegpt.ai_training_scope(user) = 'none' | 'horse_only' | 'full' (Kinnon 2026-12-16 03:38 UTC):
--        adults 'full' (private details stripped); teens 13-17 'horse_only' (horse and riding info only, scrubbed,
--        never linked back) while setting ai_training_teens is true, else 'none'; opted out or no 13+ age group 'none'.
--      Under-13 children never have accounts (parent-managed accounts come later and must default to "none").
--   6. Owner-only setting ai_training_teens (default true): Kinnon's one switch to take teens fully out.
--
-- UNDO (run as one block):
--   drop function if exists horsegpt.ai_training_allowed(uuid);
--   drop function if exists horsegpt.ai_training_scope(uuid);
--   delete from horsegpt.system_settings where key = 'ai_training_teens';
--   drop trigger if exists accounts_ai_training_stamp on horsegpt.accounts;
--   drop function if exists horsegpt.accounts_ai_training_stamp();
--   revoke update (ai_training_opt_out) on horsegpt.accounts from authenticated;
--   alter table horsegpt.accounts drop column if exists ai_training_opt_out_at, drop column if exists ai_training_opt_out;
--   delete from horsegpt.plan_features where feature_key in (select key from horsegpt.features where note like 'free-app-2026-12-16%');
--   delete from horsegpt.features where note like 'free-app-2026-12-16%';
--   -- then restore the old rows exactly as 20261216150000 seeded them:
--   delete from horsegpt.plan_features;
--   insert into horsegpt.plan_features (plan_slug, feature_key, included)
--   select p.slug, f.key, true from horsegpt.plans p cross join horsegpt.features f
--   where f.key in ('chat_questions', 'chat_history', 'horse_records', 'registry_lookup')
--      or (f.key in ('photo_questions', 'pdf_upload') and p.slug in ('plus', 'pro', 'max', 'business'))
--      or (f.key = 'team_seats' and p.slug = 'business');
--   update horsegpt.features set grp = 'chat' where key in ('chat_questions','memory','web_search','deep_research','model_choice');
--   update horsegpt.features set grp = 'chat' where key in ('chat_history','projects','share_chat','code_running','agents','connectors');
--   update horsegpt.features set grp = 'files' where key in ('photo_questions','pdf_upload','file_upload','image_making','video_making');
--   alter table horsegpt.features drop constraint features_grp_check;
--   alter table horsegpt.features add constraint features_grp_check check (grp in ('chat', 'files', 'voice', 'horses', 'team'));


-- 1. Groups
alter table horsegpt.features drop constraint if exists features_grp_check;
alter table horsegpt.features add constraint features_grp_check
  check (grp in ('chat', 'files', 'voice', 'horses', 'team', 'ai', 'app', 'storage'));

-- AI features (paid plans raise these)
update horsegpt.features set grp = 'ai', status = 'decided', note = 'AI questions a day (plans.daily_cap)' where key = 'chat_questions';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Of the daily questions, photo or PDF questions a day' where key in ('photo_questions', 'pdf_upload');
update horsegpt.features set grp = 'ai', status = 'decided', note = 'AI memory of your horses and past chats, every plan' where key = 'memory';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Web sources in answers, every plan (counts as a question)' where key = 'web_search';
update horsegpt.features set grp = 'ai', note = 'Deep research reports a month (not built yet)' where key = 'deep_research';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Plus and up' where key = 'model_choice';
update horsegpt.features set grp = 'ai' where key in ('code_running', 'agents', 'connectors', 'image_making', 'video_making', 'voice_mode');

-- App features (free on every plan)
update horsegpt.features set grp = 'app', status = 'decided', note = 'Free on every plan' where key in
  ('chat_history', 'projects', 'share_chat', 'file_upload', 'horse_records', 'registry_lookup');
update horsegpt.features set grp = 'team', status = 'decided', note = 'Business: seats you manage, one bill' where key = 'team_seats';

insert into horsegpt.features (key, name, grp, status, note, sort) values
  ('deep_answers', 'HorseGPT Deep answers a day', 'ai', 'decided', 'free-app-2026-12-16; null limit = every question', 65),
  ('paper_reads', 'AI reads uploaded papers into your records (a day)', 'ai', 'decided', 'free-app-2026-12-16; not counted as questions', 66),
  ('priority_queue', 'Ahead of the line when HorseGPT is busy', 'ai', 'decided', 'free-app-2026-12-16; Pro and Max', 67),
  ('results', 'Results, standings, events and entries', 'app', 'decided', 'free-app-2026-12-16', 410),
  ('community_records', 'Add results and fix wrong records with proof', 'app', 'decided', 'free-app-2026-12-16', 411),
  ('barn_care', 'Barn care and health records', 'app', 'decided', 'free-app-2026-12-16', 420),
  ('calendar', 'Calendar, reminders and Today', 'app', 'decided', 'free-app-2026-12-16', 421),
  ('directory', 'Farm and business pages and the directory', 'app', 'decided', 'free-app-2026-12-16', 430),
  ('marketplace', 'Marketplace listings', 'app', 'decided', 'free-app-2026-12-16; featured ads free for everyone for now (Kinnon)', 431),
  ('sales_breeding', 'Sales and auction results, breeding, stallions and incentives', 'app', 'decided', 'free-app-2026-12-16', 432),
  ('social', 'Profile, feed, posts, groups and messages', 'app', 'decided', 'free-app-2026-12-16', 440),
  ('uploads', 'Upload photos, videos and papers', 'app', 'decided', 'free-app-2026-12-16; storage allowance per plan', 450),
  ('exports', 'Download or export everything that is yours', 'app', 'decided', 'free-app-2026-12-16', 451),
  ('invites', 'Invite people; earn when they pay for an AI plan', 'app', 'decided', 'free-app-2026-12-16', 460),
  ('storage_gb', 'Photo and video storage (GB)', 'storage', 'decided', 'free-app-2026-12-16; amounts approved by Kinnon 2026-12-16 03:38 UTC', 600)
on conflict (key) do nothing;

-- 2-4. Plan rows: rebuild from one table so every plan x feature is explicit.
delete from horsegpt.plan_features;
insert into horsegpt.plan_features (plan_slug, feature_key, included, limit_value)
select v.plan_slug, v.feature_key, v.included, v.limit_value
from (values
  -- AI: questions a day mirror plans.daily_cap
  ('free','chat_questions',true,3), ('starter','chat_questions',true,30), ('plus','chat_questions',true,100),
  ('pro','chat_questions',true,300), ('max','chat_questions',true,600), ('business','chat_questions',true,100),
  ('free','photo_questions',true,1), ('starter','photo_questions',true,5), ('plus','photo_questions',true,25),
  ('pro','photo_questions',true,100), ('max','photo_questions',true,200), ('business','photo_questions',true,25),
  ('free','pdf_upload',true,1), ('starter','pdf_upload',true,5), ('plus','pdf_upload',true,25),
  ('pro','pdf_upload',true,100), ('max','pdf_upload',true,200), ('business','pdf_upload',true,25),
  ('free','deep_answers',false,0), ('starter','deep_answers',true,10), ('plus','deep_answers',true,null),
  ('pro','deep_answers',true,null), ('max','deep_answers',true,null), ('business','deep_answers',true,null),
  ('free','paper_reads',true,10), ('starter','paper_reads',true,25), ('plus','paper_reads',true,100),
  ('pro','paper_reads',true,300), ('max','paper_reads',true,600), ('business','paper_reads',true,100),
  ('free','deep_research',false,0), ('starter','deep_research',true,2), ('plus','deep_research',true,10),
  ('pro','deep_research',true,50), ('max','deep_research',true,150), ('business','deep_research',true,10),
  ('free','model_choice',false,null), ('starter','model_choice',false,null), ('plus','model_choice',true,null),
  ('pro','model_choice',true,null), ('max','model_choice',true,null), ('business','model_choice',true,null),
  ('free','priority_queue',false,null), ('starter','priority_queue',false,null), ('plus','priority_queue',false,null),
  ('pro','priority_queue',true,1), ('max','priority_queue',true,2), ('business','priority_queue',false,null),
  -- Storage (GB), approved by Kinnon 2026-12-16 03:38 UTC
  ('free','storage_gb',true,5), ('starter','storage_gb',true,25), ('plus','storage_gb',true,100),
  ('pro','storage_gb',true,500), ('max','storage_gb',true,1000), ('business','storage_gb',true,100),
  -- Business seats
  ('business','team_seats',true,null)
) as v(plan_slug, feature_key, included, limit_value)
join horsegpt.plans p on p.slug = v.plan_slug
join horsegpt.features f on f.key = v.feature_key;

-- Every app feature, and AI memory + web sources, on every plan
insert into horsegpt.plan_features (plan_slug, feature_key, included, limit_value)
select p.slug, f.key, true, null
from horsegpt.plans p cross join horsegpt.features f
where f.grp = 'app' or f.key in ('memory', 'web_search')
on conflict (plan_slug, feature_key) do update set included = true, limit_value = null;

-- 5. AI training opt-out
alter table horsegpt.accounts add column if not exists ai_training_opt_out boolean not null default false;
alter table horsegpt.accounts add column if not exists ai_training_opt_out_at timestamptz;
comment on column horsegpt.accounts.ai_training_opt_out is
  'Member said no to their uploads and entries being used to improve HorseGPT''s AI (Settings > Privacy). Default no opt-out (Kinnon 2026-12-16).';
grant update (ai_training_opt_out) on horsegpt.accounts to authenticated;

create or replace function horsegpt.accounts_ai_training_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_training_opt_out is distinct from old.ai_training_opt_out then
    new.ai_training_opt_out_at := now();
  end if;
  return new;
end;
$$;
create trigger accounts_ai_training_stamp before update of ai_training_opt_out on horsegpt.accounts
  for each row execute function horsegpt.accounts_ai_training_stamp();

-- 6. Kinnon's switch for teens (owner only).
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('ai_training_teens', 'true'::jsonb, false, true,
        'Teens 13-17: true = their horse and riding info may train the AI after scrubbing (never linked back); false = teens fully out (Kinnon 2026-12-16).')
on conflict (key) do nothing;

-- Server-side only (training jobs). What a member's entries may be used for:
--   'full'       adult, not opted out (private details stripped first)
--   'horse_only' teen 13-17, not opted out, ai_training_teens = true (scrubbed, horse and riding fields only)
--   'none'       everyone else (opted out, no 13+ age group, teens while the switch is off)
create or replace function horsegpt.ai_training_scope(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.ai_training_opt_out then 'none'
      when a.age_group = '18_plus' then 'full'
      when a.age_group = '13_17' and coalesce((select s.value = 'true'::jsonb from horsegpt.system_settings s where s.key = 'ai_training_teens'), false) then 'horse_only'
      else 'none' end
    from horsegpt.accounts a where a.user_id = p_user), 'none');
$$;
revoke all on function horsegpt.ai_training_scope(uuid) from public, anon, authenticated;

create or replace function horsegpt.ai_training_allowed(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.ai_training_scope(p_user) <> 'none';
$$;
revoke all on function horsegpt.ai_training_allowed(uuid) from public, anon, authenticated;


-- ===== safety: trigger function must not be callable by signed-out visitors (dry run 05:01Z found it) =====
revoke execute on function horsegpt.accounts_ai_training_stamp() from public, anon;

-- ===== record in migration history =====
insert into supabase_migrations.schema_migrations(version,name) values
 ('20261216230003','horsegpt_screen_gaps_p03'),('20261217010000','horsegpt_wave5_social'),('20261217020000','horsegpt_wave5_groups'),('20261217030000','horsegpt_wave5_learn'),('20261217040000','horsegpt_wave5_content'),('20261217050000','horsegpt_wave4_market'),('20261217070000','horsegpt_wave6_fixes'),('20261217080000','horsegpt_free_app_ai_plans');
