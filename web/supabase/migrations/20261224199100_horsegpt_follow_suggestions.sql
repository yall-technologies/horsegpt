-- Find people offers members and pages worth following before anything is typed: who already follows you, and who the people you
-- follow also follow. Uses the same rules as the name search and the follow lists: no blocked or muted member, no private follow,
-- and a rider under 18 only to someone already connected with them.
-- Additive. Undo: supabase/undo/UNDO_20261224199100_horsegpt_follow_suggestions.sql

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('follow_suggestions_shown', '10'::jsonb, false, true, 'How many members and pages Find people offers before a name is typed. 0 shows none.', 'integer', 0, 50, null, false, 'People to follow, shown', 'Social', 'rows')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'social-feed', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key = 'follow_suggestions_shown'
on conflict (key) do nothing;

create or replace function horsegpt.follow_suggestions()
returns table (kind text, id uuid, name text, slug text, city text, state text, follows_you boolean, shared bigint)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id where horsegpt.is_member()),
  -- the people I follow whose own follows I may see
  mine as (
    select f.target_id as id from horsegpt.follows f join me on f.follower = me.id
     where f.target_kind = 'member' and horsegpt.account_active(f.target_id) and not horsegpt.blocked_either(f.target_id)
       and (not horsegpt.is_minor_account(f.target_id) or horsegpt.is_connected(me.id, f.target_id))),
  found as (
    select 'member'::text as kind, f.follower as id, true as follows_you, false as via, f.created_at
      from horsegpt.follows f join me on f.target_id = me.id
     where f.target_kind = 'member' and not f.is_private
    union all
    select f.target_kind, f.target_id, false, true, f.created_at
      from horsegpt.follows f join mine on f.follower = mine.id
     where f.target_kind in ('member', 'profile') and not f.is_private),
  ranked as (
    select x.kind, x.id, bool_or(x.follows_you) as follows_you, count(*) filter (where x.via) as shared, max(x.created_at) as newest
      from found x, me
     where x.id <> me.id
       and not exists (select 1 from horsegpt.follows f where f.follower = me.id and f.target_kind = x.kind and f.target_id = x.id)
       and not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = x.kind and m.target_id = x.id)
     group by x.kind, x.id)
  select s.kind, s.id, s.name, s.slug, s.city, s.state, s.follows_you, s.shared from (
    select r.kind, r.id, c.display_name as name, null::text as slug, c.city, c.residence_state as state, r.follows_you, r.shared, r.newest
      from ranked r cross join me cross join lateral horsegpt.member_card(r.id) c
     where r.kind = 'member' and not horsegpt.blocked_either(r.id)
       and (not horsegpt.is_minor_account(r.id) or horsegpt.is_connected(me.id, r.id))
    union all
    select r.kind, r.id, p.name, p.slug, p.city, p.state, r.follows_you, r.shared, r.newest
      from ranked r join horsegpt.profiles p on p.id = r.id cross join me
     where r.kind = 'profile' and not p.is_minor and p.owner_id is distinct from me.id and horsegpt.social_page_visible(p.id)) s
  order by s.follows_you desc, s.shared desc, s.newest desc, s.id
  limit coalesce(horsegpt.setting_int('follow_suggestions_shown'), 0);
$$;
revoke all on function horsegpt.follow_suggestions() from public, anon;
grant execute on function horsegpt.follow_suggestions() to authenticated;
