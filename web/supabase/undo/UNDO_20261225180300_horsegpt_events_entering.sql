-- Undo of 20261225180300_horsegpt_events_entering.sql. Put the older web version back first.
drop trigger if exists entries_spot_open on horsegpt.entries;
drop trigger if exists classes_limit_raised on horsegpt.classes;
delete from core.node_sources where home_table in ('event_waitlist', 'event_partners');
CREATE OR REPLACE FUNCTION horsegpt.guard_entries()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c horsegpt.classes%rowtype; e horsegpt.events%rowtype; v_runner boolean; v_n int;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select * into e from horsegpt.events where id = new.event_id;
  if c.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_CLASS: that class is not in this event' using errcode = '22023';
  end if;
  v_runner := horsegpt.can_staff_event(new.event_id);
  if tg_op = 'INSERT' then
    if not v_runner then
      if e.status not in ('published', 'live') or c.status <> 'open'
         or (e.entries_open_at is not null and now() < e.entries_open_at)
         or (e.entries_close_at is not null and now() > e.entries_close_at) then
        raise exception 'HG_ENTRIES_CLOSED: entries are not open for this class' using errcode = '22023';
      end if;
      new.status := 'pending';
      new.back_number := null; new.draw_position := null; new.ride_at := null; new.drag_before := false;
      new.checked_in_at := null; new.scratched_at := null;
    end if;
    new.fee_cents := c.entry_fee_cents;
    if c.max_horses_per_rider is not null then
      select count(*) into v_n from horsegpt.entries x
      where x.class_id = new.class_id and x.status not in ('scratched', 'cancelled')
        and coalesce(x.rider_profile_id::text, x.entrant_id::text) = coalesce(new.rider_profile_id::text, new.entrant_id::text);
      if v_n >= c.max_horses_per_rider then
        raise exception 'HG_MAX_HORSES: % horses per rider in this class', c.max_horses_per_rider using errcode = '22023';
      end if;
    end if;
  else
    if new.event_id is distinct from old.event_id or new.class_id is distinct from old.class_id
       or (new.entrant_id is distinct from old.entrant_id
           and not (new.entrant_id is null and not exists (select 1 from auth.users u where u.id = old.entrant_id))) or new.fee_cents is distinct from old.fee_cents then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if not v_runner then
      if new.back_number is distinct from old.back_number or new.draw_position is distinct from old.draw_position
         or new.ride_at is distinct from old.ride_at or new.drag_before is distinct from old.drag_before
         or new.checked_in_at is distinct from old.checked_in_at
         or (new.status is distinct from old.status and not (new.status in ('scratched', 'cancelled')
             and old.status in ('pending', 'entered', 'paid'))) then
        raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
      end if;
    end if;
    if new.status = 'scratched' and old.status <> 'scratched' then new.scratched_at := now(); end if;
    if new.status = 'checked_in' and old.status <> 'checked_in' then new.checked_in_at := now(); end if;
  end if;
  if new.partner_entry_id is not null and not exists (
      select 1 from horsegpt.entries p where p.id = new.partner_entry_id and p.class_id = new.class_id and p.id <> new.id) then
    raise exception 'HG_BAD_PARTNER: the partner must be entered in the same class' using errcode = '22023';
  end if;
  return new;
end $function$;
drop function if exists horsegpt.class_spots_left(uuid);
drop function if exists horsegpt.class_offer_next(uuid);
drop function if exists horsegpt.entry_gave_up_spot();
drop function if exists horsegpt.class_limit_raised();
drop function if exists horsegpt.waitlist_join(uuid, uuid, text, text);
drop function if exists horsegpt.waitlist_leave(uuid);
drop function if exists horsegpt.event_spots(uuid);
drop function if exists horsegpt.event_enter_max();
drop function if exists horsegpt.entries_send(uuid, jsonb, boolean);
drop function if exists horsegpt.partner_ask(uuid, uuid);
drop function if exists horsegpt.partner_answer(uuid, boolean, uuid, text, text, boolean);
drop function if exists horsegpt.partner_asks(uuid);
alter table horsegpt.classes drop column if exists entry_limit, drop column if exists min_age, drop column if exists max_age, drop column if exists needs_membership;
alter table horsegpt.events drop column if exists entry_terms;
alter table horsegpt.entries drop column if exists terms_agreed_at;
drop table if exists horsegpt.event_partners;
drop table if exists horsegpt.event_waitlist;
