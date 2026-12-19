-- Undo 20261219110100 (Corral S3 to S7). Puts back the earlier bodies of contact_optout_set and profile_followers,
-- and removes what the file added. Group audience: rows keep their old visibility column, which never changed meaning.
begin;
create or replace function horsegpt.profile_followers(p_profile uuid, p_limit integer default 200)
  returns table (user_id uuid, name text, member_no bigint, followed_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select f.follower, horsegpt.display_name(f.follower), horsegpt.member_no_of(f.follower), f.created_at
  from horsegpt.follows f, me
  where horsegpt.social_page_visible(p_profile)
    and f.target_kind = 'profile' and f.target_id = p_profile and not f.is_private
    and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
    and (f.follower = me.id or not horsegpt.is_minor_account(f.follower) or horsegpt.is_connected(me.id, f.follower))
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;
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
  else
    delete from horsegpt.contact_optouts o where o.user_id = v_me;
  end if;
  return v_n;
end $$;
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
          coalesce(p_join_rule, 'ask'), coalesce(p_visibility, 'members'), nullif(btrim(coalesce(p_donate_url, '')), ''), p_animal)
  returning groups.id into v_id;
  insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (v_id, v_me, 'owner', 'active', now());
  return query select v_id, v_slug;
end $$;
drop table if exists horsegpt.circle_hides;
drop function if exists horsegpt.who_has_me_follows();
drop function if exists horsegpt.follow_contact_set(uuid, boolean, boolean);
drop function if exists horsegpt.follower_export(uuid);
drop function if exists horsegpt.follower_contacts(uuid);
alter table horsegpt.follows drop column if exists text_opt_in;
alter table horsegpt.follows drop column if exists share_contact;
drop function if exists horsegpt.member_field_visible(uuid, text);
drop function if exists horsegpt.social_is_parent_of(uuid);
drop table if exists horsegpt.social_field_settings;
drop trigger if exists groups_audience_sync on horsegpt.groups;
drop function if exists horsegpt.sync_group_audience();
alter table horsegpt.groups alter column join_rule set default 'ask';
alter table horsegpt.groups drop column if exists audience;
drop function if exists horsegpt.group_audience_default();
drop function if exists horsegpt.social_join_rule_default();
drop function if exists horsegpt.social_setting_int(text);
drop function if exists horsegpt.social_setting_bool(text);
commit;
