-- Undo of 20261226220900_horsegpt_breeding_joined.sql: a contract's words by the older rule. Run it after the undo of 20261226239000, which puts the shared functions back. Put the older web version back first.
create or replace function horsegpt.breeding_contract_words(p_stallion uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not (horsegpt.stallion_side(p_stallion) or horsegpt.horse_owner_or_parent(p_stallion)) then raise exception 'HG_NOT_FOUND: that stallion is not yours' using errcode = '42501'; end if;
  return coalesce((select t.body from horsegpt.breeding_contract_templates t where t.stallion_animal_id = p_stallion),
                  (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'breeding_contract_starter'));
end $$;
drop policy if exists breeding_contracts_words on horsegpt.breeding_contracts;
drop policy if exists breeding_contract_templates_words on horsegpt.breeding_contract_templates;
drop function if exists horsegpt.breeding_my_data(), horsegpt.breeding_contract_list(uuid, int), horsegpt.breeding_words_hidden();
