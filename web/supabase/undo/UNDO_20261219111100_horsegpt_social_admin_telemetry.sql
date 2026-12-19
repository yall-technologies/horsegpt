-- Undo 20261219111100 (Corral W23). Removes the Admin turn-off columns, telemetry and settings; puts back the
-- 20261219110900 community_list and community_join bodies.
begin;
drop function if exists horsegpt.admin_social_telemetry();
drop function if exists horsegpt.admin_social_item_off(text, uuid, boolean, text);
create or replace function horsegpt.community_join(p_community uuid) returns void
  language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.communities%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.communities where id = p_community;
  if not found or not horsegpt.social_item_visible(c.owner_id, c.audience) then raise exception 'HG_NOT_FOUND: no such community' using errcode = '22023'; end if;
  if c.price_ref is not null then raise exception 'HG_PAID: this community is paid; join through checkout' using errcode = '22023'; end if;
  insert into horsegpt.community_members (community_id, user_id, share_contact)
  values (c.id, v_me, horsegpt.social_setting_bool('social_share_contact_default')
                      and not exists (select 1 from horsegpt.contact_optouts o where o.user_id = v_me and o.all_businesses))
  on conflict do nothing;
end $$;

create or replace function horsegpt.community_list(p_limit integer default 50)
  returns table (id uuid, slug text, name text, about text, paid boolean, members integer, joined boolean, mine boolean)
  language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.about, c.price_ref is not null,
         (select count(*)::int from horsegpt.community_members m where m.community_id = c.id),
         exists (select 1 from horsegpt.community_members m where m.community_id = c.id and m.user_id = (select auth.uid())),
         c.owner_id = (select auth.uid())
  from horsegpt.communities c
  where horsegpt.is_member() and horsegpt.social_item_visible(c.owner_id, c.audience)
  order by c.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;
drop policy if exists communities_admin_read on horsegpt.communities;
drop policy if exists streams_admin_read on horsegpt.streams;
drop policy if exists communities_not_off on horsegpt.communities;
drop policy if exists streams_not_off on horsegpt.streams;
alter table horsegpt.communities drop column if exists turned_off_reason;
alter table horsegpt.communities drop column if exists turned_off_at;
alter table horsegpt.streams drop column if exists turned_off_reason;
alter table horsegpt.streams drop column if exists turned_off_at;
delete from horsegpt.system_settings where key in ('social_telemetry_days', 'social_scheduled_late_minutes', 'social_link_fail_alert_pct', 'social_connect_target');
commit;
