-- Undo SAAS-192. Sources stay listed when a saved event, result, sale, standing or upload points at them.
drop policy if exists events_source_on on horsegpt.events;
drop function if exists horsegpt.source_shown(uuid);
drop function if exists horsegpt.admin_source_add(text, text);
drop function if exists horsegpt.admin_source_switch(uuid, boolean, text);
delete from horsegpt.data_sources d
 where (d.match_hosts <> '{}' or d.match_labels <> '{}' or d.match_refs <> '{}' or d.match_reads <> '{}')
   and not exists (select 1 from horsegpt.events x where x.data_source_id = d.id)
   and not exists (select 1 from horsegpt.results x where x.data_source_id = d.id)
   and not exists (select 1 from horsegpt.result_uploads x where x.data_source_id = d.id)
   and not exists (select 1 from horsegpt.sale_results x where x.data_source_id = d.id)
   and not exists (select 1 from horsegpt.standings x where x.data_source_id = d.id);
alter table horsegpt.data_sources drop column if exists match_hosts, drop column if exists match_labels, drop column if exists match_refs,
  drop column if exists match_reads, drop column if exists killed_at;
