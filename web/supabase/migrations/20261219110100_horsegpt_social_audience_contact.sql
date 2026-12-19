-- Corral (social) change file S3 to S7 (Corral spec v2, Section 6.2; Phase 3 Track A, Dec 19).
-- Additive only: new columns, tables and functions; changed function bodies keep their names and shapes.
-- Nothing in mail, fleet_ops or yalls_id. Undo: undo/UNDO_20261219110100_horsegpt_social_audience_contact.sql
--   S3  Groups get an audience column that allows Public (old visibility column kept in step by a trigger, like
--       pages in 20261219052000). New groups start from Admin > Visibility (Public) and the join rule from the
--       social_join_rules list (Open). No existing row changes its meaning.
--   S4  Per-field visibility on a member's own page: social_field_settings + member_field_visible().
--   S5  Follower contact sharing (non-negotiable 2.79): follows.share_contact and follows.text_opt_in, defaults from
--       settings; follower_contacts() for the page owner and follower_export() which logs to audit_log. Do-not-
--       contact always wins. (Follow targets stay member/profile/animal/event: a group is joined, a stream gets a
--       reminder; widening that check would need a constraint swap, which this pipeline refuses.)
--   S6  who_has_me_follows(): the pages I follow and whether they have my contact; contact_optout_set() also stops
--       sharing on every follow.
--   S7  Hide a person from my circle (circle_hides), owner-only.
--   Also: profile_followers() no longer hides minor followers (his rule: minors can follow and be followed) and
--   reads its list length from social_follower_list_max instead of a fixed 500.

-- Small readers for settings and lists (used by column defaults below).
create function horsegpt.social_setting_bool(p_key text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s
                    where s.key = p_key and s.value_kind = 'boolean'), false);
$$;
alter function horsegpt.social_setting_bool(text) owner to postgres;
create function horsegpt.social_setting_int(p_key text) returns integer
  language sql stable security definer set search_path = '' as $$
  select (s.value #>> '{}')::integer from horsegpt.system_settings s where s.key = p_key and s.value_kind = 'integer';
$$;
alter function horsegpt.social_setting_int(text) owner to postgres;
create function horsegpt.social_join_rule_default() returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select l.items ->> 'default' from horsegpt.setup_lists l where l.name = 'social_join_rules'), 'open');
$$;
alter function horsegpt.social_join_rule_default() owner to postgres;

-- S3. Group audience (public, members, hidden). Old visibility column: public and members both read as members.
alter table horsegpt.groups add column audience text not null default 'public'
  constraint groups_audience_check check (audience in ('public', 'members', 'hidden'));
select set_config('horsegpt.change_reason', 'S3: group audience column added, kept in step with visibility', true);
update horsegpt.groups set audience = 'hidden' where visibility = 'hidden';
create function horsegpt.group_audience_default() returns text
  language sql stable security definer set search_path = '' as $$
  select case horsegpt.social_audience_default('group') when 'public' then 'public' when 'owner' then 'hidden'
              when 'team' then 'hidden' else 'members' end;
$$;
alter function horsegpt.group_audience_default() owner to postgres;
alter table horsegpt.groups alter column audience set default horsegpt.group_audience_default();
alter table horsegpt.groups alter column join_rule set default horsegpt.social_join_rule_default();

create function horsegpt.sync_group_audience() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.audience is not distinct from old.audience and new.visibility is distinct from old.visibility then
    new.audience := case when new.visibility = 'hidden' then 'hidden'
                         when old.audience in ('public', 'members') then old.audience else 'public' end;
  elsif tg_op = 'INSERT' and new.visibility = 'hidden' then
    new.audience := 'hidden';
  end if;
  new.visibility := case when new.audience = 'hidden' then 'hidden' else 'members' end;
  return new;
end $$;
alter function horsegpt.sync_group_audience() owner to postgres;
revoke all on function horsegpt.sync_group_audience() from public, anon, authenticated;
create trigger groups_audience_sync before insert or update of audience, visibility on horsegpt.groups
  for each row execute function horsegpt.sync_group_audience();

-- S4. A member's own pick for one field of their page (Public, Members, Followers, Only me).
create table horsegpt.social_field_settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field_key text not null check (field_key ~ '^[a-z_]{2,40}$'),
  level text not null check (level in ('public', 'members', 'followers', 'owner')),
  set_at timestamptz not null default now(),
  primary key (user_id, field_key)
);
alter table horsegpt.social_field_settings owner to postgres;
alter table horsegpt.social_field_settings enable row level security;
alter table horsegpt.social_field_settings force row level security;
revoke all on horsegpt.social_field_settings from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.social_field_settings to authenticated;
grant all on horsegpt.social_field_settings to service_role;
create policy social_field_settings_own on horsegpt.social_field_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Is the caller a linked parent or guardian of this minor? (Same rule as horse_owner_or_parent in 20261219052000.)
create function horsegpt.social_is_parent_of(p_child uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from horsegpt_lockbox.guardian_links g
    join horsegpt_lockbox.links l on l.link_id = g.minor_link
    join horsegpt.accounts ac on ac.user_id = l.user_id
    where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
      and (ac.age_group = '13_17' or ac.is_18_plus is false) and l.user_id = p_child);
$$;
alter function horsegpt.social_is_parent_of(uuid) owner to postgres;

-- Can the caller (no one signed in = a visitor) see p_owner's field? The owner and a linked parent always can.
create function horsegpt.member_field_visible(p_owner uuid, p_field text) returns boolean
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
       lvl as (select coalesce((select s.level from horsegpt.social_field_settings s where s.user_id = p_owner and s.field_key = p_field),
                               horsegpt.social_audience_default('person_page')) as level)
  select me.uid = p_owner
      or horsegpt.social_is_parent_of(p_owner)
      or case lvl.level
           when 'public' then true
           when 'members' then me.uid is not null
           when 'followers' then exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'member' and f.target_id = p_owner)
           else false end
  from me, lvl;
$$;
alter function horsegpt.member_field_visible(uuid, text) owner to postgres;
grant execute on function horsegpt.member_field_visible(uuid, text) to anon, authenticated;

-- S5. Follower contact sharing. Defaults come from settings (share on per Decision C1; texting off until opted in).
alter table horsegpt.follows add column share_contact boolean not null default horsegpt.social_setting_bool('social_share_contact_default');
alter table horsegpt.follows add column text_opt_in boolean not null default horsegpt.social_setting_bool('social_text_opt_in_default');

-- Opted-in, active followers of a page with their phone and email, for the page owner only. Do-not-contact wins.
create function horsegpt.follower_contacts(p_profile uuid)
  returns table (user_id uuid, name text, phone text, email text, text_ok boolean, followed_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select f.follower, horsegpt.display_name(f.follower), u.phone::text, u.email::text, f.text_opt_in, f.created_at
  from horsegpt.follows f
  join horsegpt.profiles p on p.id = f.target_id and p.owner_id = (select auth.uid())
  join auth.users u on u.id = f.follower
  where f.target_kind = 'profile' and f.target_id = p_profile and f.share_contact
    and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
    and not exists (select 1 from horsegpt.contact_optouts o where o.user_id = f.follower and o.all_businesses)
  order by f.created_at desc;
$$;
alter function horsegpt.follower_contacts(uuid) owner to postgres;
revoke all on function horsegpt.follower_contacts(uuid) from public, anon;
grant execute on function horsegpt.follower_contacts(uuid) to authenticated;

-- Same rows, and a log line in audit_log saying who exported which list and how many rows.
create function horsegpt.follower_export(p_profile uuid)
  returns table (user_id uuid, name text, phone text, email text, text_ok boolean, followed_at timestamptz)
  language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  if not exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_OWNER: only the page owner can export its followers' using errcode = '42501';
  end if;
  if not coalesce((select ff.enabled from horsegpt.feature_flags ff where ff.key = 'social_follower_export'), false) then
    raise exception 'HG_OFF: follower export is switched off right now' using errcode = '42501';
  end if;
  return query select * from horsegpt.follower_contacts(p_profile);
  get diagnostics v_n = row_count;
  perform horsegpt.audit_write('social.follower_export', 'profile', p_profile::text, null, jsonb_build_object('rows', v_n), null);
end $$;
alter function horsegpt.follower_export(uuid) owner to postgres;
revoke all on function horsegpt.follower_export(uuid) from public, anon;
grant execute on function horsegpt.follower_export(uuid) to authenticated;

-- A follower switches sharing or texting for one page they follow.
create function horsegpt.follow_contact_set(p_profile uuid, p_share boolean, p_text boolean) returns void
  language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.follows set share_contact = coalesce(p_share, share_contact),
                              text_opt_in = coalesce(p_text, text_opt_in) and coalesce(p_share, share_contact)
   where follower = (select auth.uid()) and target_kind = 'profile' and target_id = p_profile;
  if not found then raise exception 'HG_NOT_FOUND: you do not follow that page' using errcode = '22023'; end if;
end $$;
alter function horsegpt.follow_contact_set(uuid, boolean, boolean) owner to postgres;
revoke all on function horsegpt.follow_contact_set(uuid, boolean, boolean) from public, anon;
grant execute on function horsegpt.follow_contact_set(uuid, boolean, boolean) to authenticated;

-- S6. Pages I follow and whether each has my contact.
create function horsegpt.who_has_me_follows()
  returns table (page_id uuid, page_name text, page_slug text, share_contact boolean, text_opt_in boolean, since timestamptz)
  language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug, f.share_contact, f.text_opt_in, f.created_at
  from horsegpt.follows f join horsegpt.profiles p on p.id = f.target_id
  where f.follower = (select auth.uid()) and f.target_kind = 'profile' and horsegpt.is_member()
  order by f.created_at desc;
$$;
alter function horsegpt.who_has_me_follows() owner to postgres;
revoke all on function horsegpt.who_has_me_follows() from public, anon;
grant execute on function horsegpt.who_has_me_follows() to authenticated;

create or replace function horsegpt.contact_optout_set(p_on boolean) returns integer
  language plpgsql security definer set search_path = '' as $$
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
    update horsegpt.follows f set share_contact = false, text_opt_in = false where f.follower = v_me and (f.share_contact or f.text_opt_in);
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  else
    delete from horsegpt.contact_optouts o where o.user_id = v_me;
  end if;
  return v_n;
end $$;

-- S7. Hide a person from my circle (they stay followed; their posts and suggestions leave my feed).
create table horsegpt.circle_hides (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hidden_user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_user_id),
  check (user_id <> hidden_user_id)
);
alter table horsegpt.circle_hides owner to postgres;
alter table horsegpt.circle_hides enable row level security;
alter table horsegpt.circle_hides force row level security;
revoke all on horsegpt.circle_hides from public, anon, authenticated;
grant select, insert, delete on horsegpt.circle_hides to authenticated;
grant all on horsegpt.circle_hides to service_role;
create policy circle_hides_own on horsegpt.circle_hides for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Followers of a page: minors are listed like anyone (his rule); list length from the admin setting.
create or replace function horsegpt.profile_followers(p_profile uuid, p_limit integer default 200)
  returns table (user_id uuid, name text, member_no bigint, followed_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select f.follower, horsegpt.display_name(f.follower), horsegpt.member_no_of(f.follower), f.created_at
  from horsegpt.follows f
  where horsegpt.social_page_visible(p_profile)
    and f.target_kind = 'profile' and f.target_id = p_profile and not f.is_private
    and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), coalesce(horsegpt.social_setting_int('social_follower_list_max'), 500));
$$;

-- New groups take the admin's join rule (Open) when the form sends none (was a fixed 'ask').
CREATE OR REPLACE FUNCTION "horsegpt"."group_create"("p_name" "text", "p_kind" "text", "p_about" "text" DEFAULT NULL::"text", "p_join_rule" "text" DEFAULT 'ask'::"text", "p_visibility" "text" DEFAULT 'members'::"text", "p_city" "text" DEFAULT NULL::"text", "p_state" "text" DEFAULT NULL::"text", "p_donate_url" "text" DEFAULT NULL::"text", "p_animal" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "slug" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
          coalesce(p_join_rule, horsegpt.social_join_rule_default()), coalesce(p_visibility, 'members'), nullif(btrim(coalesce(p_donate_url, '')), ''), p_animal)
  returning groups.id into v_id;
  insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (v_id, v_me, 'owner', 'active', now());
  return query select v_id, v_slug;
end $$;
