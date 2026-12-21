-- Undo Lane 5 pathways.
drop function if exists horsegpt.knowledge_register_thing(uuid, text, uuid);
delete from core.graph_pathways
 where pathway_key in (
   'knowledge_governs','knowledge_fee','knowledge_applies','knowledge_supersedes',
   'knowledge_owned','proactive_daysheet','open_ag_circle','ingest_provenance'
 );
