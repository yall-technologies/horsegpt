-- Corral W37 (Phase 3 Track A), S21: groups plus and group admin.
--   groups.parent_id (sub-groups) and groups.allow_anonymous; group_posts.anonymous and group_posts.channel_id;
--   group_questions and group_answers (join questions), group_rules, group_channels, group_badges, and
--   group_auto_rules (approve when the join questions are answered; hold posts with chosen words). Anonymous posts
--   show "Anonymous member" to everyone but the writer and the group's admins. Admin switches:
--   social_group_anonymous (owners can allow anonymous posts) and social_group_ai (group AI helpers).
-- Additive only. Undo: supabase/undo/UNDO_20261219112100_*.sql.

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_group_anonymous', true, false, 'Group owners can allow anonymous posts. Off: new posts are never anonymous.'),
  ('social_group_ai', true, false, 'Group AI helpers (summaries, rule checks). Off: no group AI.')
on conflict (key) do nothing;

alter table horsegpt.groups add column parent_id uuid references horsegpt.groups (id) on delete set null;
alter table horsegpt.groups add column allow_anonymous boolean not null default false;
alter table horsegpt.group_posts add column anonymous boolean not null default false;
create table horsegpt.group_channels (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  about text check (char_length(about) <= 300),
  position integer not null default 1,
  unique (group_id, name)
);
alter table horsegpt.group_posts add column channel_id uuid references horsegpt.group_channels (id) on delete set null;
grant select (anonymous, channel_id) on horsegpt.group_posts to authenticated;
create table horsegpt.group_questions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  position integer not null default 1,
  question text not null check (char_length(btrim(question)) between 2 and 300),
  required boolean not null default true
);
create table horsegpt.group_answers (
  question_id uuid not null references horsegpt.group_questions (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  answer text not null check (char_length(btrim(answer)) between 1 and 1000),
  answered_at timestamptz not null default now(),
  primary key (question_id, user_id)
);
create table horsegpt.group_rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  position integer not null default 1,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text check (char_length(body) <= 1000)
);
create table horsegpt.group_badges (
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null check (badge in ('new_member', 'rising', 'top_contributor', 'helper', 'admin_pick')),
  given_at timestamptz not null default now(),
  primary key (group_id, user_id, badge)
);
create table horsegpt.group_auto_rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  kind text not null check (kind in ('approve_if_answered', 'hold_posts_with_words')),
  words text[] not null default '{}',
  enabled boolean not null default true,
  unique (group_id, kind)
);
alter table horsegpt.group_channels enable row level security;
alter table horsegpt.group_questions enable row level security;
alter table horsegpt.group_answers enable row level security;
alter table horsegpt.group_rules enable row level security;
alter table horsegpt.group_badges enable row level security;
alter table horsegpt.group_auto_rules enable row level security;
grant select, insert, update, delete on horsegpt.group_channels, horsegpt.group_questions, horsegpt.group_rules,
  horsegpt.group_badges, horsegpt.group_auto_rules to authenticated;
grant select, insert, update on horsegpt.group_answers to authenticated;

-- Members (and anyone who can see the group) read rules, questions and channels; the group's admins write them.
create policy group_channels_read on horsegpt.group_channels for select to authenticated using (horsegpt.group_visible(group_id));
create policy group_channels_admin on horsegpt.group_channels for all to authenticated using (horsegpt.group_admin(group_id)) with check (horsegpt.group_admin(group_id));
create policy group_questions_read on horsegpt.group_questions for select to authenticated using (horsegpt.group_visible(group_id));
create policy group_questions_admin on horsegpt.group_questions for all to authenticated using (horsegpt.group_admin(group_id)) with check (horsegpt.group_admin(group_id));
create policy group_rules_read on horsegpt.group_rules for select to authenticated using (horsegpt.group_visible(group_id));
create policy group_rules_admin on horsegpt.group_rules for all to authenticated using (horsegpt.group_admin(group_id)) with check (horsegpt.group_admin(group_id));
create policy group_badges_read on horsegpt.group_badges for select to authenticated using (horsegpt.group_visible(group_id));
create policy group_badges_admin on horsegpt.group_badges for all to authenticated using (horsegpt.group_admin(group_id)) with check (horsegpt.group_admin(group_id));
create policy group_auto_rules_admin on horsegpt.group_auto_rules for all to authenticated using (horsegpt.group_admin(group_id)) with check (horsegpt.group_admin(group_id));
create function horsegpt.group_of_question(p_question uuid) returns uuid
  language sql stable security definer set search_path = '' as $$ select q.group_id from horsegpt.group_questions q where q.id = p_question; $$;
alter function horsegpt.group_of_question(uuid) owner to postgres;
grant execute on function horsegpt.group_of_question(uuid) to authenticated;
create policy group_answers_own on horsegpt.group_answers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.group_visible(horsegpt.group_of_question(question_id)));
create policy group_answers_admin_read on horsegpt.group_answers for select to authenticated using (horsegpt.group_admin(horsegpt.group_of_question(question_id)));

-- Owner settings: parent group and whether members may post anonymously (needs the Admin switch).
create function horsegpt.group_settings_plus(p_group uuid, p_parent uuid, p_allow_anonymous boolean) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.group_admin(p_group) then
    raise exception 'HG_NOT_YOURS: only the group''s admins change this' using errcode = '42501';
  end if;
  if p_parent = p_group or (p_parent is not null and not horsegpt.group_admin(p_parent)) then
    raise exception 'HG_NOT_YOURS: pick a group you run as the parent' using errcode = '42501';
  end if;
  update horsegpt.groups set parent_id = p_parent,
    allow_anonymous = coalesce(p_allow_anonymous, false) and horsegpt.social_flag('social_group_anonymous')
  where id = p_group;
end;
$$;
alter function horsegpt.group_settings_plus(uuid, uuid, boolean) owner to postgres;
grant execute on function horsegpt.group_settings_plus(uuid, uuid, boolean) to authenticated;

-- Post in a group with a channel and, where the group allows it, anonymously. Uses group_post_add for its rules.
create function horsegpt.group_post_add_plus(p_group uuid, p_body text, p_anonymous boolean default false, p_channel uuid default null)
  returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_anonymous and not (horsegpt.social_flag('social_group_anonymous')
                          and coalesce((select g.allow_anonymous from horsegpt.groups g where g.id = p_group), false)) then
    raise exception 'HG_OFF: this group does not take anonymous posts' using errcode = '22023';
  end if;
  if p_channel is not null and not exists (select 1 from horsegpt.group_channels c where c.id = p_channel and c.group_id = p_group) then
    raise exception 'HG_BAD_CHANNEL: that channel is not in this group' using errcode = '22023';
  end if;
  v_id := horsegpt.group_post_add(p_group, p_body);
  update horsegpt.group_posts set anonymous = coalesce(p_anonymous, false), channel_id = p_channel where id = v_id;
  return v_id;
end;
$$;
alter function horsegpt.group_post_add_plus(uuid, text, boolean, uuid) owner to postgres;
grant execute on function horsegpt.group_post_add_plus(uuid, text, boolean, uuid) to authenticated;

-- Hold posts with the group's chosen words for its admins to look at.
create function horsegpt.group_posts_hold_words() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.group_auto_rules r, unnest(r.words) w
             where r.group_id = new.group_id and r.kind = 'hold_posts_with_words' and r.enabled
               and strpos(lower(coalesce(new.body, '')), lower(btrim(w))) > 0) then
    new.hidden_at := now();
    new.hidden_by := (select g.owner_id from horsegpt.groups g where g.id = new.group_id);
  end if;
  return new;
end;
$$;
alter function horsegpt.group_posts_hold_words() owner to postgres;
create trigger group_posts_hold_words before insert on horsegpt.group_posts for each row execute function horsegpt.group_posts_hold_words();

-- Approve a join request once every required question is answered, when the group turned that rule on.
create function horsegpt.group_answers_auto_approve() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_group uuid := horsegpt.group_of_question(new.question_id);
begin
  if exists (select 1 from horsegpt.group_auto_rules r where r.group_id = v_group and r.kind = 'approve_if_answered' and r.enabled)
     and not exists (select 1 from horsegpt.group_questions q where q.group_id = v_group and q.required
                     and not exists (select 1 from horsegpt.group_answers a where a.question_id = q.id and a.user_id = new.user_id)) then
    update horsegpt.group_members set status = 'active', joined_at = now()
    where group_id = v_group and user_id = new.user_id and status = 'requested';
  end if;
  return new;
end;
$$;
alter function horsegpt.group_answers_auto_approve() owner to postgres;
create trigger group_answers_auto_approve after insert or update on horsegpt.group_answers for each row execute function horsegpt.group_answers_auto_approve();

-- Group posts with channel and anonymous marks (the group page's list; same rules as group_post_list).
create function horsegpt.group_post_list_plus(p_group uuid, p_channel uuid default null, p_before timestamptz default null, p_limit integer default 20)
  returns table (id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb, created_at timestamptz, mine boolean, can_delete boolean, anonymous boolean, channel_id uuid)
  language sql stable security definer set search_path = '' as $$
  select l.id, l.author, l.author_name, l.body, l.share_kind, l.share_snapshot, l.created_at, l.mine, l.can_delete, p.anonymous, p.channel_id
  from horsegpt.group_post_list(p_group, p_before, greatest(1, least(coalesce(p_limit, 20), 100))) l
  join horsegpt.group_posts p on p.id = l.id
  where p_channel is null or p.channel_id = p_channel;
$$;
alter function horsegpt.group_post_list_plus(uuid, uuid, timestamptz, integer) owner to postgres;
grant execute on function horsegpt.group_post_list_plus(uuid, uuid, timestamptz, integer) to authenticated;

-- The group post list now hides anonymous writers from everyone but the writer and the group's admins.
CREATE OR REPLACE FUNCTION horsegpt.group_post_list(p_group uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb, created_at timestamp with time zone, mine boolean, can_delete boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id,
         case when p.anonymous and p.author <> (select auth.uid()) and not horsegpt.group_admin(p.group_id) and not horsegpt.is_admin() then null else p.author end,
         case when p.anonymous and p.author <> (select auth.uid()) and not horsegpt.group_admin(p.group_id) and not horsegpt.is_admin() then 'Anonymous member' else horsegpt.safe_name(p.author) end,
         p.body, p.share_kind, p.share_snapshot, p.created_at,
         p.author = (select auth.uid()), p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id)
  from horsegpt.group_posts p
  where p.group_id = p_group and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$function$;
