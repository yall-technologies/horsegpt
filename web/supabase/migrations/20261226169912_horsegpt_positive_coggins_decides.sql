-- When two Coggins for one horse say different things about the same test day, the positive one decides, whichever was saved last.
-- Before: the last one saved decided, so a negative saved after a positive for the same day made the horse count as ready, and nobody was told.
-- Now: readiness, the horse's card and event check-in all take the positive one, and the member is told to look at both papers.
-- A test on a later day still replaces an older one, as before. Adds two functions and one trigger, replaces two functions. Changes no saved row.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226169912_horsegpt_positive_coggins_decides.sql

-- Anything that could be a positive, read wide on purpose: it only ever keeps a horse from counting as ready until somebody looks.
-- The screens read the same rule in web/lib/coggins-plain.ts (mayBePositive): change both together (supabase/test/rls_coggins_positive_decides.mjs).
create function horsegpt.coggins_may_be_positive(p_result text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_result ~* 'pos|reactiv|\+', false) and not horsegpt.coggins_plain_negative(p_result);
$$;
revoke all on function horsegpt.coggins_may_be_positive(text) from public, anon, authenticated;
grant execute on function horsegpt.coggins_may_be_positive(text) to service_role;

-- As in 20261226160200, but for the order: on the newest test day a positive comes first.
create or replace function horsegpt.coggins_standing(p_horse uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
    from (select r.id, r.occurred_on, r.details ->> 'result' as said,
                 least(coalesce(r.expires_on, r.next_due_on, (r.occurred_on + interval '12 months')::date),
                       (r.occurred_on + make_interval(months => horsegpt.setting_int('daysheet_coggins_months', 12)))::date) as until
            from horsegpt.care_records r
           where r.animal_id = p_horse and r.kind = 'coggins'
           order by r.occurred_on desc, horsegpt.coggins_may_be_positive(r.details ->> 'result') desc, r.created_at desc
           limit 1) c
   where horsegpt.coggins_plain_negative(c.said) and c.until >= current_date
     and c.occurred_on <= current_date + 1; -- a day ahead is still today in some time zones
$$;

-- Event check-in, in the same order. Nothing else in it is different.
create or replace function horsegpt.gate_coggins(p_event uuid)
returns table (entry_id uuid, tested_on date, expires_on date, result text) language sql stable security definer set search_path = '' as $$
  select en.id,
         c.occurred_on,
         coalesce(c.expires_on, c.next_due_on, (c.occurred_on + interval '12 months')::date),
         nullif(left(coalesce(c.details->>'result', ''), 20), '')
  from horsegpt.entries en
  cross join lateral (
    select r.occurred_on, r.expires_on, r.next_due_on, r.details
    from horsegpt.care_records r
    where r.animal_id = en.animal_id and r.kind = 'coggins'
    order by r.occurred_on desc, horsegpt.coggins_may_be_positive(r.details ->> 'result') desc, r.created_at desc
    limit 1
  ) c
  where en.event_id = p_event and en.animal_id is not null
    and en.status not in ('scratched', 'cancelled')
    and horsegpt.can_staff_event(p_event)
$$;

-- However a Coggins is saved, the horse's owner is told when it disagrees with another one for the same day. So is the member who saved it, if they may see that other one.
create function horsegpt.coggins_disagree()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.care_records%rowtype; v_owner uuid; v_horse text; v_who uuid;
        v_said text := new.details ->> 'result'; v_pos boolean := horsegpt.coggins_may_be_positive(new.details ->> 'result');
begin
  if tg_op = 'UPDATE' and old.kind = new.kind and old.animal_id is not distinct from new.animal_id and old.occurred_on = new.occurred_on
     and old.details ->> 'result' is not distinct from v_said then return null; end if; -- nothing that matters here was changed
  if not v_pos and not horsegpt.coggins_plain_negative(v_said) then return null; end if;
  select r.* into o from horsegpt.care_records r
   where r.animal_id = new.animal_id and r.kind = 'coggins' and r.occurred_on = new.occurred_on and r.id <> new.id
     and case when v_pos then horsegpt.coggins_plain_negative(r.details ->> 'result') else horsegpt.coggins_may_be_positive(r.details ->> 'result') end
   order by (r.created_by = v_me) desc nulls last, r.only_me, r.created_at desc limit 1;
  if not found then return null; end if;
  select a.owner_id, coalesce(nullif(btrim(a.barn_name), ''), a.name) into v_owner, v_horse from horsegpt.animals a where a.id = new.animal_id;
  for v_who in
    select v_owner where v_owner is not null
    union
    select v_me where v_me is not null and (o.created_by = v_me or (coalesce(horsegpt.can_see_horse(o.animal_id, o.area_code), false)
      and (not o.only_me or horsegpt.horse_owner_or_parent(o.animal_id)) and not horsegpt.health_closed(o.animal_id, horsegpt.health_group(o.area_code, o.kind))))
  loop
    perform horsegpt.notify(v_who, 'safety', 'coggins_disagree', left(v_horse || '''s Coggins papers don''t agree', 200),
      'For the test on ' || to_char(new.occurred_on, 'FMMonth FMDD, YYYY') || ', one paper on file reads negative and another reads positive or isn''t clear. ' || v_horse
        || ' doesn''t count as ready until you check. Look at both papers. If one was saved wrong, take that record off. If the positive is right, call your vet now.',
      '/care/' || new.animal_id, null, 'care_record', new.id);
  end loop;
  return null;
end $$;
revoke all on function horsegpt.coggins_disagree() from public, anon, authenticated;
create trigger care_records_coggins_disagree after insert or update on horsegpt.care_records
  for each row when (new.kind = 'coggins' and new.animal_id is not null) execute function horsegpt.coggins_disagree();
