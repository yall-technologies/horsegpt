-- One wiki page per subject: a fact saved as kind 'other' joins the page of the same name that already has a real kind
-- (e.g. "Cloverleaf barrel racing pattern" was a 'rule' page and an 'other' page). Existing rows are moved once (logged
-- in wiki_merge_log as old ref 'other:<name>'); an exact duplicate is retired, never deleted. New 'other' facts take the
-- existing kind from then on.
-- Undo: supabase/undo/UNDO_20261217139000_horsegpt_wiki_other_kind_merge.sql
do $$
declare r record; v_kind text;
begin
  perform set_config('horsegpt.wiki_merge', 'on', true);
  for r in select f.id, f.subject_ref, f.field, f.value_norm, f.source_id from horsegpt.known_facts f
            where f.subject_kind = 'other' and f.status <> 'retired' loop
    select o.subject_kind into v_kind from horsegpt.known_facts o
     where lower(o.subject_ref) = lower(r.subject_ref) and o.subject_kind <> 'other' and o.status <> 'retired'
     group by o.subject_kind order by count(*) desc limit 1;
    continue when v_kind is null;
    if exists (select 1 from horsegpt.known_facts d where d.subject_kind = v_kind and d.subject_ref = r.subject_ref
                and d.field = r.field and d.value_norm = r.value_norm and d.source_id is not distinct from r.source_id) then
      update horsegpt.known_facts set status = 'retired' where id = r.id;
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action)
        values (r.id, 'other:' || r.subject_ref, v_kind || ':' || r.subject_ref, 'retired_duplicate');
    else
      update horsegpt.known_facts set subject_kind = v_kind where id = r.id;
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action)
        values (r.id, 'other:' || r.subject_ref, v_kind || ':' || r.subject_ref, 'moved');
    end if;
  end loop;
  perform set_config('horsegpt.wiki_merge', 'off', true);
end $$;

create or replace function horsegpt.known_facts_other_kind()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text;
begin
  if new.subject_kind = 'other' then
    select o.subject_kind into v_kind from horsegpt.known_facts o
     where lower(o.subject_ref) = lower(new.subject_ref) and o.subject_kind <> 'other' and o.status <> 'retired'
     group by o.subject_kind order by count(*) desc limit 1;
    new.subject_kind := coalesce(v_kind, 'other');
  end if;
  return new;
end $$;
revoke all on function horsegpt.known_facts_other_kind() from public, anon, authenticated;
drop trigger if exists known_facts_other_kind on horsegpt.known_facts;
create trigger known_facts_other_kind before insert on horsegpt.known_facts
  for each row execute function horsegpt.known_facts_other_kind();
