-- Corral W44 (Phase 3 Track A), S28: the event layer on top of the Events app's records.
--   The event and its RSVP rows stay the Events app's (events, event_rsvps; 'maybe' shows as Interested, so its
--   allowed values are not touched). Corral adds social_rsvp (going, interested or clear, through one checked door),
--   event_rsvp_summary (going and interested counts, friends and people I follow who are going, my answer),
--   event_attendees (who is going; Public like the rest of a profile), event_invites (invite friends; the invitee is
--   notified) and an 'event' feed scope (posts tagged with the event). posts.actor_page_id and
--   post_comments.actor_page_id shipped in W38 (change file 20261219112200).
-- Additive only. Undo: supabase/undo/UNDO_20261219112800_*.sql.

create table horsegpt.event_invites (
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  inviter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invitee uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, inviter, invitee),
  check (inviter <> invitee)
);
create index event_invites_invitee_idx on horsegpt.event_invites (invitee, created_at desc);

create function horsegpt.social_rsvp(p_event uuid, p_status text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: no such event' using errcode = '22023'; end if;
  if p_status is null then
    delete from horsegpt.event_rsvps where event_id = p_event and user_id = (select auth.uid());
  elsif p_status in ('going', 'interested') then
    insert into horsegpt.event_rsvps (event_id, user_id, status) values (p_event, (select auth.uid()), case p_status when 'going' then 'going' else 'maybe' end)
    on conflict (event_id, user_id) do update set status = excluded.status;
  else
    raise exception 'HG_BAD_STATUS: going or interested' using errcode = '22023';
  end if;
end $$;
alter function horsegpt.social_rsvp(uuid, text) owner to postgres;
grant execute on function horsegpt.social_rsvp(uuid, text) to authenticated;

create function horsegpt.event_rsvp_summary(p_event uuid)
  returns table (going integer, interested integer, friends_going uuid[], mine text)
  language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from horsegpt.event_rsvps r where r.event_id = p_event and r.status = 'going'),
         (select count(*)::int from horsegpt.event_rsvps r where r.event_id = p_event and r.status = 'maybe'),
         array(select r.user_id from horsegpt.event_rsvps r
               where r.event_id = p_event and r.status = 'going' and r.user_id <> (select auth.uid()) and not horsegpt.blocked_either(r.user_id)
                 and (horsegpt.are_friends(r.user_id, (select auth.uid())) or horsegpt.follows_member((select auth.uid()), r.user_id))
               order by r.created_at desc limit 12),
         (select case r.status when 'going' then 'going' when 'maybe' then 'interested' end
            from horsegpt.event_rsvps r where r.event_id = p_event and r.user_id = (select auth.uid()))
  where horsegpt.can_view_event(p_event);
$$;
alter function horsegpt.event_rsvp_summary(uuid) owner to postgres;
grant execute on function horsegpt.event_rsvp_summary(uuid) to authenticated;

create function horsegpt.event_attendees(p_event uuid, p_limit integer)
  returns table (member uuid, status text)
  language sql stable security definer set search_path = '' as $$
  select r.user_id, case r.status when 'going' then 'going' else 'interested' end
  from horsegpt.event_rsvps r
  where horsegpt.can_view_event(p_event) and r.event_id = p_event and r.status in ('going', 'maybe') and not horsegpt.blocked_either(r.user_id)
  order by r.status, r.created_at desc
  limit least(greatest(p_limit, 1), 500);
$$;
alter function horsegpt.event_attendees(uuid, integer) owner to postgres;
grant execute on function horsegpt.event_attendees(uuid, integer) to authenticated;

create function horsegpt.event_invite_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if not horsegpt.can_view_event(new.event_id) then raise exception 'HG_NOT_FOUND: no such event' using errcode = '22023'; end if;
  if horsegpt.blocked_either(new.invitee) then raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023'; end if;
  select name into e from horsegpt.events where id = new.event_id;
  perform horsegpt.notify(new.invitee, 'follows', 'event_invite', 'You are invited to ' || left(e.name, 150), null,
                          '/feed/event/' || new.event_id, new.inviter, 'event', new.event_id);
  return new;
end $$;
alter function horsegpt.event_invite_rule() owner to postgres;
create trigger event_invite_rule before insert on horsegpt.event_invites for each row execute function horsegpt.event_invite_rule();

-- Feed scope 'event': posts tagged with the event (p_ref is the event id).
CREATE OR REPLACE FUNCTION horsegpt.social_scope_ok(p_scope text, p_post uuid, p_author uuid, p_ref uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p_scope
    when 'friends' then horsegpt.are_friends(p_author, (select auth.uid()))
    when 'favorites' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                                  where l.owner = (select auth.uid()) and l.kind = 'favorites' and m.member = p_author)
    when 'list' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                             where l.id = p_ref and l.owner = (select auth.uid()) and m.member = p_author)
    when 'hashtag' then horsegpt.hashtags_on() and exists (select 1 from horsegpt.post_hashtags h where h.post_id = p_post and h.hashtag_id = p_ref)
    when 'tags' then horsegpt.hashtags_on() and (exists (select 1 from horsegpt.post_hashtags h join horsegpt.tag_follows f on f.hashtag_id = h.hashtag_id
                             where h.post_id = p_post and f.owner = (select auth.uid()))
                     or (coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                         and exists (select 1 from horsegpt.hub_follows hf join horsegpt.hubs u on u.id = hf.hub_id and u.active
                                     join horsegpt.hashtags t on t.tag = any (u.tags) join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                     where hf.owner = (select auth.uid()) and h.post_id = p_post)))
    when 'hub' then coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                    and exists (select 1 from horsegpt.hubs u join horsegpt.hashtags t on t.tag = any (u.tags)
                                join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                where u.id = p_ref and u.active and h.post_id = p_post)
    when 'event' then exists (select 1 from horsegpt.post_tags t where t.post_id = p_post and t.tag_kind = 'event' and t.tag_id = p_ref)
    else false end;
$function$;

alter table horsegpt.event_invites enable row level security;
create policy event_invites_read on horsegpt.event_invites for select to authenticated using (inviter = (select auth.uid()) or invitee = (select auth.uid()));
create policy event_invites_send on horsegpt.event_invites for insert to authenticated with check (inviter = (select auth.uid()));
create policy event_invites_delete on horsegpt.event_invites for delete to authenticated using (inviter = (select auth.uid()) or invitee = (select auth.uid()));
grant select, insert, delete on horsegpt.event_invites to authenticated;
