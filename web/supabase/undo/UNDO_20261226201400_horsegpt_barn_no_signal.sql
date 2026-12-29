-- Undo of 20261226201400_horsegpt_barn_no_signal.sql. Notices sent to one location go back to being for the whole barn. Hours and stock already sent stay.
CREATE OR REPLACE FUNCTION horsegpt.barn_announcements_list(p_barn uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, barn_id uuid, barn_name text, audience text, title text, body text, sender_id uuid, sender_name text, sent_count integer, created_at timestamp with time zone, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.id, b.barn_id, p.name, b.audience, b.title, b.body, b.sender_id, horsegpt.safe_name(b.sender_id),
         case when horsegpt.barn_can_announce(b.barn_id) then b.sent_count end, b.created_at, b.sender_id = (select auth.uid())
  from horsegpt.barn_announcements b join horsegpt.profiles p on p.id = b.barn_id
  where (p_barn is null or b.barn_id = p_barn) and b.hidden_at is null
    and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id)
    and not horsegpt.blocked_either(b.sender_id)
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
drop trigger if exists calendar_events_priced_repeat on horsegpt.calendar_events;
drop trigger if exists barn_charges_chore_once on horsegpt.barn_charges;
drop function if exists horsegpt.guard_priced_repeat(), horsegpt.chore_bills_once();
create or replace function horsegpt.chore_reopen(p_event uuid, p_occurs_at timestamptz) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.calendar_complete(p_event, p_occurs_at, 'reopen');
  delete from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at;
  delete from horsegpt.barn_charges c where c.from_id = p_event and c.on_date = p_occurs_at::date and c.invoice_id is null;
end $$;
drop policy if exists barn_announcements_site on horsegpt.barn_announcements;
drop function if exists horsegpt.barn_announce_at(uuid, text, text, text, uuid), horsegpt.barn_announcement_here(uuid, uuid, uuid), horsegpt._barn_at_site(uuid, uuid, uuid),
  horsegpt.barn_clock_late(uuid, text, timestamptz, uuid, text), horsegpt.stock_change_once(uuid, uuid, numeric, text, text, uuid, bigint, text);
alter table horsegpt.barn_announcements drop column if exists site_id, drop column if exists one_site;
drop table if exists horsegpt.barn_late_sends;
delete from core.node_sources where home_table = 'barn_late_sends';
delete from horsegpt.setting_definitions where key = 'barn_late_hours';
delete from horsegpt.system_settings where key = 'barn_late_hours';
