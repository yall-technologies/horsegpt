-- Undo: the device list, helper list, consent list and follow lock go away. Helpers and locks already saved stay in their tables, and a saved follow lock stops working.
drop trigger if exists follows_lock_check on horsegpt.follows;
drop trigger if exists delegates_told on horsegpt.delegates;
drop function if exists horsegpt._follow_lock_check();
drop function if exists horsegpt._helper_told();
drop function if exists horsegpt.guardian_follow_lock(uuid, boolean);
drop function if exists horsegpt.guardian_follow_locks();
drop function if exists horsegpt._teen_follow_locked(uuid);
drop function if exists horsegpt.my_child_consents();
drop function if exists horsegpt.my_helpers();
drop function if exists horsegpt.my_sign_ins_end(uuid);
drop function if exists horsegpt.my_sign_ins();
CREATE OR REPLACE FUNCTION horsegpt.my_children()
 RETURNS TABLE(child_id uuid, first_name text, last_name text, profile_id uuid, slug text, show_full_name boolean, thirteen_on date, adult_on date, can_move boolean, moved_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.first_name, c.last_name, c.profile_id, p.slug, c.show_full_name, c.thirteen_on, c.adult_on,
         c.thirteen_on <= current_date and c.moved_at is null, c.moved_at
  from horsegpt_lockbox.child_riders c left join horsegpt.profiles p on p.id = c.profile_id
  where c.guardian_link = horsegpt_lockbox.my_link()
  order by c.created_at;
$function$
;
CREATE OR REPLACE FUNCTION horsegpt.guardian_add_child(p_first text, p_last text, p_birth_date date, p_consent_version text, p_ai_training boolean DEFAULT false)
 RETURNS TABLE(child_id uuid, profile_id uuid, slug text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_child uuid; v_prof uuid; v_slug text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_ADULT_ONLY: a parent or guardian 18 or older adds a child' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '18 years' then
    raise exception 'HG_CHILD_AGE: child riders are under 18; 18 and older get their own account' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_consent_version, ''))) = 0 then
    raise exception 'HG_CONSENT: the parent must agree first' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.child_riders c where c.guardian_link = v_link and c.moved_at is null) >= horsegpt.setting_int('children_per_parent_max', 10) then
    raise exception 'HG_CHILD_LIMIT: % child riders per parent', horsegpt.setting_int('children_per_parent_max', 10) using errcode = '54000';
  end if;
  v_slug := 'rider-' || encode(extensions.gen_random_bytes(6), 'hex');
  insert into horsegpt.profiles (kind, slug, name, is_minor, owner_id)
  values ('rider', v_slug, horsegpt.initials(p_first, p_last), true, v_me) returning id into v_prof;
  insert into horsegpt_lockbox.child_riders (guardian_link, first_name, last_name, thirteen_on, adult_on, profile_id)
  values (v_link, btrim(p_first), btrim(p_last), (p_birth_date + interval '13 years')::date,
          (p_birth_date + interval '18 years')::date, v_prof)
  returning id into v_child;
  insert into horsegpt_lockbox.guardian_links (guardian_link, child_id, approved_at) values (v_link, v_child, now());
  insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
  values (v_link, v_child, 'child_account', left(btrim(p_consent_version), 40));
  if coalesce(p_ai_training, false) then
    insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
    values (v_link, v_child, 'ai_training', left(btrim(p_consent_version), 40));
  end if;
  return query select v_child, v_prof, v_slug;
end $function$
;
