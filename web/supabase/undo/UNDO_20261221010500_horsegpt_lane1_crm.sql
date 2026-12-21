drop function if exists horsegpt.lane1_broadcast_open(uuid);
drop function if exists horsegpt.lane1_crm_contact_allowed(uuid, uuid);
drop function if exists horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean);
drop function if exists horsegpt.lane1_follow_entity(uuid, text, uuid, boolean);
drop table if exists horsegpt.crm_who_has_me;
drop table if exists horsegpt.crm_export_tokens;
drop table if exists horsegpt_lockbox.crm_contact_consents;
drop table if exists horsegpt.crm_follows;
