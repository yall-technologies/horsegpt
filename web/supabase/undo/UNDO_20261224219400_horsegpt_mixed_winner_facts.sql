-- Undoes 20261224219400. Puts back exactly the facts that file rested, read from the change log. A fact someone changed since then is left alone.
select set_config('horsegpt.fact_reason', 'undo of 20261224219400', true);
update horsegpt.known_facts k set status = 'official'
 where k.status = 'retired'
   and (select l.reason from horsegpt.fact_change_log l where l.fact_id = k.id and l.new_status is not null order by l.id desc limit 1)
       = '20261224219400 mixed divisions or go-rounds in one place';
select set_config('horsegpt.fact_reason', '', true);
