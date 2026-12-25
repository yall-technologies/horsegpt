-- Undo for 20261223087700_horsegpt_saved_facts_search.sql
drop function horsegpt.saved_facts_for(text, text[], integer);
drop index horsegpt.known_facts_words_idx;
CREATE OR REPLACE FUNCTION horsegpt.known_fact_visible(p_status text, p_kind text, p_ref text, p_animal uuid, p_event uuid, p_rider uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_member() and p_status <> 'retired'
    and (p_rider is null or not exists (select 1 from horsegpt.profiles p where p.id = p_rider and p.is_minor))
    and not horsegpt.is_suppressed('rider_profile', p_rider::text)
    and not (p_kind = 'person' and (horsegpt.is_suppressed('rider_name', p_ref) or horsegpt.is_suppressed('rider_profile', p_ref)))
    and not (p_kind = 'horse' and (horsegpt.is_suppressed('registry_horse', p_ref) or horsegpt.is_suppressed('horse_name', p_ref)
                                   or horsegpt.is_suppressed('animal', p_ref)))
    and not horsegpt.is_suppressed('animal', p_animal::text)
    and not (p_kind = 'event' and horsegpt.is_suppressed('event', p_ref))
    and not horsegpt.is_suppressed('event', p_event::text)
    and not (p_kind = 'result' and horsegpt.is_suppressed('result', p_ref));
$function$;
drop function horsegpt.known_fact_showable(text, text, text, uuid, uuid, uuid);
delete from horsegpt.setting_definitions where key = 'saved_facts_reach';
delete from horsegpt.system_settings where key = 'saved_facts_reach';
