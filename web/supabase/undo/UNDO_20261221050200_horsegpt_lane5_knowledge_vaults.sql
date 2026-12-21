-- Undo Lane 5 knowledge vaults. Leaves the vector extension in place.
drop function if exists horsegpt.search_knowledge_chunks(uuid, text, integer);
drop table if exists horsegpt.knowledge_watch_jobs;
drop table if exists horsegpt.knowledge_vault_chunks;
drop table if exists horsegpt.knowledge_docs;
drop table if exists horsegpt.knowledge_notebooks;
