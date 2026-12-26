-- A follower can share their contact with a page and take it back; group rules, questions and approval; how posts do; what a linked parent and My data show.
-- Undo: supabase/undo/UNDO_20261225130400_horsegpt_social_contacts_groups.sql

-- Whether a page may see this follower's contact right now. Asked every time, so an opt-out, a closed account or a block works at once.
create or replace function horsegpt.contact_shared(p_follower uuid, p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.follow_contacts fc join horsegpt.follows f on f.follower = fc.user_id and f.target_kind = 'profile' and f.target_id = fc.profile_id and f.created_at <= fc.shared_at
    join horsegpt.accounts a on a.user_id = f.follower join horsegpt.profiles p on p.id = f.target_id
    where fc.user_id = p_follower and fc.profile_id = p_page and a.status = 'active'
      and not horsegpt.is_minor_account(p_follower) and (a.adult_on is null or a.adult_on <= current_date - make_interval(years => greatest(horsegpt.setting_int('follow_contact_min_age', 18) - 18, 0)))
      and not exists (select 1 from horsegpt.contact_optouts o where o.user_id = p_follower and o.all_businesses)
      and not exists (select 1 from horsegpt.blocks b where (b.blocker = p_follower and b.blocked = p.owner_id) or (b.blocker = p.owner_id and b.blocked = p_follower)));
$$;

create or replace function horsegpt.follow_contact_set(p_page uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(p_on, false) then
    if horsegpt.is_minor_account(v_me) then raise exception 'HG_TOO_YOUNG' using errcode = '42501'; end if;
    if exists (select 1 from horsegpt.contact_optouts o where o.user_id = v_me and o.all_businesses) then raise exception 'HG_OPTED_OUT' using errcode = '42501'; end if;
  end if;
  if not coalesce(p_on, false) then delete from horsegpt.follow_contacts c where c.user_id = v_me and c.profile_id = p_page; return; end if;
  if not exists (select 1 from horsegpt.follows f where f.follower = v_me and f.target_kind = 'profile' and f.target_id = p_page) or not horsegpt.social_page_visible(p_page) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  insert into horsegpt.follow_contacts (user_id, profile_id) values (v_me, p_page) on conflict (user_id, profile_id) do update set shared_at = clock_timestamp();
  if not horsegpt.contact_shared(v_me, p_page) then raise exception 'HG_TOO_YOUNG' using errcode = '42501'; end if;
end $$;

-- The followers who said yes, for the page's owner and team admins only.
create or replace function horsegpt.page_contacts(p_page uuid)
returns table (name text, phone text, email text, since timestamptz, texts boolean, emails boolean) language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return query select a.first_name || ' ' || a.last_name, u.phone::text, u.email::text, c.shared_at, coalesce(y.tcpa_ok, false), coalesce(y.canspam_ok, false)
    from horsegpt.follow_contacts c join horsegpt.accounts a on a.user_id = c.user_id join auth.users u on u.id = c.user_id
    left join lateral (select k.tcpa_ok, k.canspam_ok from horsegpt_lockbox.crm_contact_consents k
                        where k.member_id = c.user_id and k.business_id = p_page order by k.logged_at desc limit 1) y on true
   where c.profile_id = p_page and horsegpt.contact_shared(c.user_id, p_page) order by c.shared_at desc limit 20000;
end $$;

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
    union all
    select 'follow', c.profile_id, 'follower', c.shared_at
      from horsegpt.follow_contacts c where c.user_id = (select auth.uid()) and horsegpt.contact_shared(c.user_id, c.profile_id)
  ) x join horsegpt.profiles p on p.id = x.page_id
  where horsegpt.is_member()
  order by x.since desc limit 500;
$$;

create or replace function horsegpt.contact_optout_set(p_on boolean)
returns integer language plpgsql security definer set search_path = '' as $$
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
    delete from horsegpt.follow_contacts c where c.user_id = v_me;
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  else
    delete from horsegpt.contact_optouts o where o.user_id = v_me;
  end if;
  return v_n;
end $$;

-- Groups: rules, up to a few questions, whether posts wait for an admin, whether links are allowed, and the bigger group this one is a chapter of.
create or replace function horsegpt.group_rules_set(p_group uuid, p_rules text, p_questions text[], p_approve boolean, p_block_links boolean, p_parent uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_q text[] := array(select left(btrim(x), 200) from unnest(coalesce(p_questions, '{}')) x where btrim(x) <> '');
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  if cardinality(v_q) > horsegpt.setting_int('group_questions_max', 5) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('group_questions_max', 5) using errcode = '54000'; end if;
  if p_parent is not null and (p_parent = p_group or not horsegpt.group_admin(p_parent) or exists (select 1 from horsegpt.groups g where g.id = p_parent and g.parent_id is not null)
     or exists (select 1 from horsegpt.groups g where g.parent_id = p_group)) then raise exception 'HG_NOT_ALLOWED: pick a group you run that is not a chapter' using errcode = '42501'; end if;
  update horsegpt.groups g set rules = nullif(left(btrim(coalesce(p_rules, '')), 2000), ''), join_questions = v_q, approve_posts = coalesce(p_approve, false), block_links = coalesce(p_block_links, false), parent_id = p_parent where g.id = p_group;
end $$;

create or replace function horsegpt.group_ask(p_group uuid, p_note text, p_answers text[])
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text; v_q int; v_a text[] := array(select left(btrim(x), 500) from unnest(coalesce(p_answers, '{}')) x);
begin
  if not horsegpt.group_visible(p_group) then raise exception 'HG_NOT_FOUND: that group is not here' using errcode = '22023'; end if;
  select cardinality(g.join_questions) into v_q from horsegpt.groups g where g.id = p_group and g.join_rule = 'ask';
  if coalesce(v_q, 0) > 0 and (cardinality(v_a) <> v_q or '' = any (v_a)) and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status in ('invited', 'active')) then
    raise exception 'HG_ANSWER_ALL' using errcode = '22023';
  end if;
  v_status := horsegpt.group_join(p_group, p_note);
  update horsegpt.group_members m set answers = v_a where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'requested';
  return v_status;
end $$;

-- Answers are for the admins who decide. Once somebody is in, they go, so other members never read them.
create or replace function horsegpt.group_answers_clear()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'active' then new.answers := '{}'; end if;
  return new;
end $$;
create trigger group_members_answers before update of status on horsegpt.group_members for each row execute function horsegpt.group_answers_clear();

create or replace function horsegpt.group_numbers(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'members', (select count(*) from horsegpt.group_members m where m.group_id = p_group and m.status = 'active'),
    'joined', (select count(*) from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.joined_at > d.since),
    'posts', (select count(*) from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > d.since) + (select count(*) from horsegpt.group_posts o where o.group_id = p_group and o.created_at > d.since),
    'comments', (select count(*) from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > d.since),
    'active', (select count(distinct x.who) from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > d.since
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > d.since
      union all select r.user_id from horsegpt.post_reactions r join horsegpt.posts p on p.id = r.post_id where p.group_id = p_group and r.created_at > d.since
      union all select o.author from horsegpt.group_posts o where o.group_id = p_group and o.created_at > d.since) x))
    from (select now() - interval '30 days' as since) d);
end $$;

-- Marks beside a name in a group: new lately, and whoever posts and comments most.
create or replace function horsegpt.group_badges(p_group uuid)
returns table (user_id uuid, badge text) language sql stable security definer set search_path = '' as $$
  select m.user_id, 'new' from horsegpt.group_members m where horsegpt.in_group(p_group) and m.group_id = p_group and m.status = 'active' and m.role = 'member' and m.joined_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
  union all
  (select x.who, 'top' from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)) x
    where horsegpt.in_group(p_group) group by 1 having count(*) >= horsegpt.setting_int('group_top_min', 5) order by count(*) desc, 1 limit horsegpt.setting_int('group_top_shown', 3));
$$;

-- How my posts, or a page's, did. Only totals: nobody is named.
create or replace function horsegpt.social_numbers(p_page uuid default null, p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_since timestamptz := now() - interval '1 day' * greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not horsegpt.is_member() or (p_page is not null and not horsegpt.speaks_for_page(p_page)) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return (with mine as (select p.id, p.author, p.kind, p.body, p.created_at from horsegpt.posts p where p.state = 'live' and case when p_page is null then p.author = v_me and p.as_profile is null else p.as_profile = p_page end),
    each as (select m.id, m.kind, m.body, m.created_at,
      (select count(*) from horsegpt.post_views v where v.post_id = m.id and v.user_id <> m.author and v.first_at > v_since) as people,
      (select count(*) from horsegpt.post_reactions r where r.post_id = m.id and r.user_id <> m.author and r.created_at > v_since) as reactions,
      (select count(*) from horsegpt.post_comments c where c.post_id = m.id and c.author <> m.author and c.created_at > v_since) as comments,
      (select count(*) from horsegpt.post_saves s where s.post_id = m.id and s.user_id <> m.author and s.saved_at > v_since) as saves from mine m)
    select jsonb_build_object('posts', (select count(*) from mine where created_at > v_since and kind = 'post'), 'stories', (select count(*) from mine where created_at > v_since and kind = 'story'),
      'reached', (select count(distinct v.user_id) from horsegpt.post_views v join mine m on m.id = v.post_id where v.user_id <> m.author and v.first_at > v_since),
      'reactions', coalesce(sum(e.reactions), 0), 'comments', coalesce(sum(e.comments), 0), 'saves', coalesce(sum(e.saves), 0),
      'watched_seconds', (select coalesce(sum(v.seconds), 0) from horsegpt.post_views v join mine m on m.id = v.post_id where v.user_id <> m.author and v.last_at > v_since),
      'new_followers', (select count(*) from horsegpt.follows f where f.created_at > v_since and f.target_kind = case when p_page is null then 'member' else 'profile' end and f.target_id = coalesce(p_page, v_me)),
      'top', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'body', left(coalesce(t.body, ''), 80), 'people', t.people, 'reactions', t.reactions, 'comments', t.comments, 'saves', t.saves) order by t.score desc)
        from (select x.*, x.people + x.reactions + x.comments + x.saves as score from each x where x.kind = 'post' and x.people + x.reactions + x.comments + x.saves > 0 order by score desc, x.created_at desc limit 5) t), '[]'::jsonb))
    from each e);
end $$;

create or replace function horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer default 100)
returns table (kind text, at timestamptz, ref uuid, detail text) language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, case when p.kind = 'story' then 'Story: ' else '' end || case when p.state in ('draft', 'scheduled', 'archived', 'deleted') then '(' || p.state || ') ' else '' end
             || left(coalesce(p.body, 'Photo or video'), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'comment', c.created_at, c.post_id, left(c.body, 500) from horsegpt.post_comments c where c.author = p_teen
      union all
      select 'comment_received', c.created_at, c.post_id, left(horsegpt.safe_name(c.author) || ': ' || c.body, 500)
        from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.author = p_teen and c.author <> p_teen and c.hidden_at is null
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
     ) x) y where y.nth <= v_n order by y.at desc;
end $$;

-- My data: everything the four apps keep about a member goes in the download too.
CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'));
end $function$;

-- Reporting: a story, a page's post and a group's post can be reported by whoever sees them.
CREATE OR REPLACE FUNCTION horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: % reports a day; try again tomorrow', horsegpt.setting_int('reports_per_day', 10) using errcode = '54000';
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
    where p.id = p_id and horsegpt.post_open(p);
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
end $function$;

revoke all on function horsegpt.contact_shared(uuid, uuid), horsegpt.follow_contact_set(uuid, boolean), horsegpt.page_contacts(uuid), horsegpt.group_rules_set(uuid, text, text[], boolean, boolean, uuid),
  horsegpt.group_ask(uuid, text, text[]), horsegpt.group_answers_clear(), horsegpt.group_numbers(uuid), horsegpt.group_badges(uuid), horsegpt.social_numbers(uuid, integer) from public, anon, authenticated;
grant execute on function horsegpt.follow_contact_set(uuid, boolean), horsegpt.page_contacts(uuid), horsegpt.group_rules_set(uuid, text, text[], boolean, boolean, uuid), horsegpt.group_ask(uuid, text, text[]),
  horsegpt.group_numbers(uuid), horsegpt.group_badges(uuid), horsegpt.social_numbers(uuid, integer) to authenticated;
