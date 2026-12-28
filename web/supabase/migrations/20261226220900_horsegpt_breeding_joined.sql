-- Breeding and Stallions together with Horse Health, Messages and Directory (20261226190000): what Breeding keeps about a member for "Download my data", and a contract's words kept from a teen with no linked parent.
-- The lines it adds to the functions the apps share are in 20261226239000.
-- Changes no saved row. Undo: web/supabase/undo/UNDO_20261226220900_horsegpt_breeding_joined.sql

-- 1) A contract is an adult's own words. The person reading is under 18 and no parent is linked now (one may have been when it was sent): they see that there is a contract, its terms and who signed, not the words.
create or replace function horsegpt.breeding_words_hidden()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_minor_account((select auth.uid())) and not horsegpt.is_linked_parent(null, (select auth.uid()));
$$;
create policy breeding_contracts_words on horsegpt.breeding_contracts as restrictive for select to authenticated using (not (select horsegpt.breeding_words_hidden()));
create policy breeding_contract_templates_words on horsegpt.breeding_contract_templates as restrictive for select to authenticated using (not (select horsegpt.breeding_words_hidden()));
create or replace function horsegpt.breeding_contract_words(p_stallion uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not (horsegpt.stallion_side(p_stallion) or horsegpt.horse_owner_or_parent(p_stallion)) then raise exception 'HG_NOT_FOUND: that stallion is not yours' using errcode = '42501'; end if;
  return coalesce((select t.body from horsegpt.breeding_contract_templates t where t.stallion_animal_id = p_stallion and not horsegpt.breeding_words_hidden()),
                  (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'breeding_contract_starter'));
end $$;

-- The contracts of one booking for either side, newest first. body and done_note come back empty, with words_hidden true, for a teen with no linked parent.
create or replace function horsegpt.breeding_contract_list(p_breeding uuid, p_limit int default 20)
returns table (id uuid, terms jsonb, body text, state text, on_paper boolean, sent_at timestamptz, done_at timestamptz, done_note text, words_hidden boolean, signatures jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, c.terms, case when not h.hidden then c.body end, c.state, c.on_paper, c.sent_at, c.done_at, case when not h.hidden then c.done_note end, h.hidden,
         (select coalesce(jsonb_agg(jsonb_build_object('side', s.side, 'typed_name', s.typed_name, 'for_minor', s.for_minor, 'signed_at', s.signed_at, 'words_mark', s.words_mark) order by s.signed_at), '[]'::jsonb)
            from horsegpt.breeding_contract_signatures s where s.contract_id = c.id)
    from horsegpt.breeding_contracts c cross join (select horsegpt.breeding_words_hidden() as hidden) h
   where c.breeding_id = p_breeding and horsegpt.breeding_party(p_breeding) is not null
   order by c.sent_at desc limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- 2) What keeps a horse from being put together with a copy. Every line that was there stays; the five last ones are Breeding's.

-- 3) Download my data. What Breeding and Stallions keeps about the signed-in member: their own breedings, what was asked of their stallion or mare, and what they typed. Another person shows by name, never by id.
-- Left out: a foaling device's code (it works like a key), a signature's fingerprint, and the private note somebody else wrote on a breeding.
create or replace function horsegpt.breeding_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_ids uuid[]; v_runs uuid[]; v_hidden boolean := horsegpt.breeding_words_hidden();
  who constant text[] := array['created_by', 'answered_by', 'saved_by', 'sent_by', 'signed_by', 'asked_by', 'decided_by', 'user_id', 'added_by', 'raised_by', 'taken_by', 'ended_by', 'owner_id'];
begin
  if v_me is null then return '{}'; end if;
  -- Breedings I typed or asked for, and those on a mare or stallion I own.
  select coalesce(array_agg(b.id), '{}') into v_ids from horsegpt.breedings b
   where b.created_by = v_me or exists (select 1 from horsegpt.animals an where an.owner_id = v_me and an.id in (b.mare_animal_id, b.stallion_animal_id));
  -- Of those, the foal watches that are mine to run.
  select coalesce(array_agg(b.id), '{}') into v_runs from horsegpt.breedings b left join horsegpt.animals an on an.id = b.mare_animal_id
   where b.id = any (v_ids) and (an.owner_id = v_me or (b.mare_animal_id is null and b.created_by = v_me));
  return jsonb_build_object(
    'breedings', coalesce((select jsonb_agg(to_jsonb(x) - who - case when x.created_by = v_me then '' else 'notes' end || jsonb_build_object('written_by', case when x.asked_at is not null or horsegpt.is_minor_account(x.created_by) then horsegpt.display_name_safe(x.created_by) else horsegpt.display_name(x.created_by) end)) from horsegpt.breedings x where x.id = any (v_ids)), '[]'),
    'planned_crosses', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.planned_crosses x where x.owner_id = v_me), '[]'),
    'stallion_details', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.stallion_details x join horsegpt.animals an on an.id = x.animal_id and an.owner_id = v_me), '[]'),
    'stallion_semen_log', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallion_semen_log x where x.owner_id = v_me), '[]'),
    'stallionrow_tanks', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallionrow_tanks x where x.owner_id = v_me), '[]'),
    'stallionrow_breedings', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallionrow_breedings x where x.owner_id = v_me), '[]'),
    'stallionrow_public_pages', coalesce((select jsonb_agg(to_jsonb(x) - who - 'claim_token') from horsegpt.stallionrow_public_pages x where x.owner_id = v_me), '[]'),
    'stallion_seasons', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallion_seasons x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'breeding_rights', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_rights x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.stallion_animal_id and an.owner_id = v_me)), '[]'),
    'breeding_contract_templates', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_contract_templates x where not v_hidden and (x.saved_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.stallion_animal_id and an.owner_id = v_me))), '[]'),
    'breeding_contracts', coalesce((select jsonb_agg(to_jsonb(x) - who - case when v_hidden then array['body', 'done_note'] else '{}'::text[] end || jsonb_build_object(
        'signatures', (select jsonb_agg(jsonb_build_object('side', s.side, 'typed_name', s.typed_name, 'for_minor', s.for_minor, 'signed_at', s.signed_at)) from horsegpt.breeding_contract_signatures s where s.contract_id = x.id)))
      from horsegpt.breeding_contracts x where x.breeding_id = any (v_ids) or x.sent_by = v_me or exists (select 1 from horsegpt.breeding_contract_signatures g where g.contract_id = x.id and g.signer = v_me)), '[]'),
    'breeding_certificates', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_certificates x where x.breeding_id = any (v_ids) or x.signed_by = v_me), '[]'),
    'semen_orders', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('asked_by', horsegpt.display_name_safe(x.asked_by))) from horsegpt.semen_orders x where x.breeding_id = any (v_ids) or x.asked_by = v_me), '[]'),
    'foal_watch_people', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('person', horsegpt.display_name_safe(x.user_id))) from horsegpt.foal_watch_people x where x.breeding_id = any (v_runs) or v_me in (x.user_id, x.added_by)), '[]'),
    'foal_alarms', coalesce((select jsonb_agg(to_jsonb(x) - who - case when x.raised_by is distinct from v_me and horsegpt.blocks_between(x.raised_by, v_me) then 'note' else '' end) from horsegpt.foal_alarms x where x.breeding_id = any (v_runs) or v_me in (x.raised_by, x.taken_by, x.ended_by)), '[]'),
    'foal_devices', coalesce((select jsonb_agg(to_jsonb(x) - 'token') from horsegpt_lockbox.foal_devices x where x.breeding_id = any (v_runs)), '[]'),
    'offspring_choices', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.offspring_choices x where x.decided_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.parent_animal_id and an.owner_id = v_me)), '[]'));
end $$;

revoke all on function horsegpt.breeding_words_hidden(), horsegpt.breeding_contract_list(uuid, int), horsegpt.breeding_my_data() from public, anon, authenticated;
grant execute on function horsegpt.breeding_words_hidden(), horsegpt.breeding_contract_list(uuid, int) to authenticated;
