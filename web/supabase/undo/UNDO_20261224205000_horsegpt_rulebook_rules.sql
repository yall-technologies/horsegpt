-- Undo for migrations/20261224205000_horsegpt_rulebook_rules.sql: takes out the rows it added, every edit made to them since, and the edit door. The audit log keeps each edit.
drop function if exists horsegpt.rulebook_set_rule(uuid, text, text, text, text);
delete from horsegpt.rulebook_rules r using (select org_id, title from horsegpt.rulebook_rules where id::text like '55555555-5555-4555-8555-%') mine
  where r.org_id = mine.org_id and r.title = mine.title;
delete from horsegpt.rulebook_orgs where id in ('11111111-1111-4111-8111-000000000010', '11111111-1111-4111-8111-000000000011', '11111111-1111-4111-8111-000000000012', '11111111-1111-4111-8111-000000000013', '11111111-1111-4111-8111-000000000014', '11111111-1111-4111-8111-000000000015', '11111111-1111-4111-8111-000000000016', '11111111-1111-4111-8111-000000000017');
