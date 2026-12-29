-- Admin's switch for Meet (app_meet) closes Meet. Leaving, blocking, reporting and deleting your own card always work.
-- Changes no saved row and does not touch the switch itself.
-- Undo: supabase/undo/UNDO_20261226151000_horsegpt_meet_switch.sql
-- While Meet is off this answers yes only between two members who already matched, so they can still report each other's card.
CREATE OR REPLACE FUNCTION horsegpt.meet_visible(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_adult_account((select auth.uid())) and horsegpt.is_adult_account(p_user)
     and exists (select 1 from horsegpt.meet_profiles me where me.user_id = (select auth.uid()) and me.is_on and me.hidden_at is null)
     and exists (select 1 from horsegpt.meet_profiles t where t.user_id = p_user and t.is_on and t.hidden_at is null)
     and not horsegpt.blocked_either(p_user)
     and (horsegpt.flag_on('app_meet')
       or (exists (select 1 from horsegpt.meet_choices a where a.chooser = (select auth.uid()) and a.target = p_user and a.choice = 'interested')
         and exists (select 1 from horsegpt.meet_choices b where b.chooser = p_user and b.target = (select auth.uid()) and b.choice = 'interested')));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_cards(p_limit integer DEFAULT 20)
 RETURNS TABLE(user_id uuid, display_name text, about text, looking_for text[], disciplines text, state text, interested_in_me boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.disciplines, t.state, false
  from horsegpt.meet_profiles t
  where (select horsegpt.flag_on('app_meet')) and t.user_id <> (select auth.uid()) and horsegpt.meet_visible(t.user_id)
    and not exists (select 1 from horsegpt.meet_choices c where c.chooser = (select auth.uid()) and c.target = t.user_id)
  order by (t.state is not distinct from (select m.state from horsegpt.meet_profiles m where m.user_id = (select auth.uid()))) desc,
           t.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_choose(p_user uuid, p_choice text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.flag_on('app_meet') then raise exception 'HG_MEET_OFF: Meet is turned off right now' using errcode = '42501'; end if;
  if p_choice not in ('interested', 'pass') then raise exception 'Unknown choice' using errcode = '22023'; end if;
  if not horsegpt.meet_visible(p_user) or p_user = v_me then
    raise exception 'HG_NOT_FOUND: that card is not here' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.meet_choices c
       where c.chooser = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('meet_choices_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('meet_choices_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt.meet_choices (chooser, target, choice) values (v_me, p_user, p_choice)
  on conflict (chooser, target) do update set choice = excluded.choice, created_at = now();
  if p_choice = 'interested' and exists (select 1 from horsegpt.meet_choices c
       where c.chooser = p_user and c.target = v_me and c.choice = 'interested') then
    perform horsegpt.notify(p_user, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', v_me, 'member', v_me);
    perform horsegpt.notify(v_me, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', p_user, 'member', p_user);
    return 'match';
  end if;
  return 'saved';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_is_match(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.flag_on('app_meet') and horsegpt.meet_visible(p_user)
     and exists (select 1 from horsegpt.meet_choices a where a.chooser = (select auth.uid()) and a.target = p_user and a.choice = 'interested')
     and exists (select 1 from horsegpt.meet_choices b where b.chooser = p_user and b.target = (select auth.uid()) and b.choice = 'interested');
$function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_matches()
 RETURNS TABLE(user_id uuid, display_name text, about text, looking_for text[], state text, matched_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.state, greatest(a.created_at, b.created_at)
  from horsegpt.meet_choices a
  join horsegpt.meet_choices b on b.chooser = a.target and b.target = a.chooser and b.choice = 'interested'
  join horsegpt.meet_profiles t on t.user_id = a.target
  where (select horsegpt.flag_on('app_meet')) and a.chooser = (select auth.uid()) and a.choice = 'interested' and horsegpt.meet_visible(a.target)
  order by 6 desc limit 200;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_set(p_on boolean, p_about text DEFAULT NULL::text, p_looking_for text[] DEFAULT NULL::text[], p_disciplines text DEFAULT NULL::text, p_state text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  if coalesce(p_on, false) and not horsegpt.flag_on('app_meet') then
    raise exception 'HG_MEET_OFF: Meet is turned off right now' using errcode = '42501';
  end if;
  insert into horsegpt.meet_profiles (user_id, about, looking_for, disciplines, state, is_on)
  values (v_me, nullif(btrim(coalesce(p_about, '')), ''), coalesce(p_looking_for, '{riding_buddy}'),
          nullif(btrim(coalesce(p_disciplines, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''), coalesce(p_on, false))
  on conflict (user_id) do update set
    about = case when p_about is null then horsegpt.meet_profiles.about else excluded.about end,
    looking_for = case when p_looking_for is null then horsegpt.meet_profiles.looking_for else excluded.looking_for end,
    disciplines = case when p_disciplines is null then horsegpt.meet_profiles.disciplines else excluded.disciplines end,
    state = case when p_state is null then horsegpt.meet_profiles.state else excluded.state end,
    is_on = excluded.is_on;
  return case when coalesce(p_on, false) then 'on' else 'off' end;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_meet_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- (an admin hiding a card skips the age check, so a frozen account's card can still be hidden)
  if coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' and not horsegpt.is_adult_account(new.user_id) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  -- turning a card on follows Admin's switch; turning it off always works
  if new.is_on and (tg_op = 'INSERT' or not old.is_on) and not horsegpt.flag_on('app_meet') then
    raise exception 'HG_MEET_OFF: Meet is turned off right now' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (new.hidden_at is not null or new.hidden_by is not null) then
    raise exception 'That field cannot be set' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
     and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $function$;

-- Your own card and staff's view stay. This only narrows the read rule already there, the way *_hide_test does. A read rule runs as the member, who may not call flag_on, so it asks flags(), the members' own door.
create policy meet_profiles_switch on horsegpt.meet_profiles as restrictive for select to authenticated using (
  user_id = (select auth.uid()) or (select horsegpt.is_admin())
  or (select coalesce(bool_or(f.enabled), false) from horsegpt.flags() f where f.key = 'app_meet'));
