-- Undo for 20261225190200_horsegpt_biz_pages: puts back the functions that were there before and takes away the new ones.
begin;
CREATE OR REPLACE FUNCTION horsegpt.directory_save(p_profile uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid; p record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.name, x.slug, x.service_kind, x.city, x.state into p
  from horsegpt.profiles x where x.id = p_profile and x.service_kind is not null and not x.is_minor and x.hidden_at is null;
  if p.id is null then raise exception 'HG_NOT_FOUND: that page is not in the directory' using errcode = '22023'; end if;
  select v.id into v_id from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = v_me and v.barn_id is null;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.providers (created_by, kind, name, city, state, notes, source_profile_id)
  values (v_me,
          case when p.service_kind in ('vet', 'farrier', 'dentist', 'chiropractor', 'therapist', 'trainer', 'hauler', 'feed_store',
                                       'breeding_station', 'insurance') then p.service_kind else 'other' end,
          p.name, p.city, p.state, 'From the HorseGPT directory: /profiles/' || p.slug, p.id)
  returning id into v_id;
  return v_id;
end $function$;
drop function if exists horsegpt.my_businesses();
drop function if exists horsegpt.biz_edit_decide(uuid,boolean);
drop function if exists horsegpt.biz_edit_suggest(uuid,text,text,text);
drop function if exists horsegpt.biz_seen(uuid,text);
drop function if exists horsegpt.biz_find(jsonb);
drop function if exists horsegpt.biz_cards(text[],uuid[]);
drop function if exists horsegpt.biz_page(uuid);
drop function if exists horsegpt.biz_drop(uuid,text,uuid);
drop function if exists horsegpt.biz_put(uuid,text,jsonb);
drop function if exists horsegpt.biz_save(uuid,jsonb);
drop function if exists horsegpt.biz_tell_searches(uuid);
drop function if exists horsegpt.biz_words(text,jsonb,integer);
drop function if exists horsegpt.biz_stars(uuid);
drop function if exists horsegpt.biz_reply_mark(uuid);
drop function if exists horsegpt.biz_miles(numeric,numeric,numeric,numeric);
drop function if exists horsegpt.biz_check_hours(jsonb,text);
drop function if exists horsegpt.biz_open_now(jsonb,text);
drop function if exists horsegpt.biz_name(uuid);
drop function if exists horsegpt.biz_shown(uuid);
commit;
