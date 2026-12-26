-- Undo of 20261226030500_horsegpt_vaults_and_how_tos.sql. Undo the later Learn files first and put the older web version back.
delete from horsegpt.academy_explainers where page_path is not null;
drop function if exists horsegpt.vault_ok(uuid),
  horsegpt.vault_mine(uuid),
  horsegpt.vaults_list(uuid),
  horsegpt.vault_save(uuid, text, text, uuid),
  horsegpt.vault_put_away(uuid, boolean),
  horsegpt.vault_doc_add(uuid, text, text, jsonb),
  horsegpt.vault_doc_remove(uuid),
  horsegpt.vault_docs(uuid),
  horsegpt.vault_search(uuid, text),
  horsegpt.how_to_save(uuid, text, text, text, text[], text),
  horsegpt.how_to_remove(uuid);
