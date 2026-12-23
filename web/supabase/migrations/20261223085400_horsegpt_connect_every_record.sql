-- The records already saved: every node first, then the links between them.
-- Undo: web/supabase/undo/UNDO_20261223085400_horsegpt_connect_every_record.sql

select core.sync_table(n.home_table, true) from core.node_sources n where not n.on_demand and n.private_links order by n.home_table;
select core.sync_table(s.source_table, false)
  from (select distinct p.source_table from core.graph_pathways p left join core.node_sources n on n.home_table = p.source_table
         where p.source_table is not null and not coalesce(n.on_demand, false) order by 1) s;
