-- Undo Day-1 RBAC and setting definitions.
drop table if exists horsegpt.user_scope_roles;
drop table if exists horsegpt.role_capabilities;
drop table if exists horsegpt.roles;
drop table if exists horsegpt.admin_webauthn_credentials;
drop table if exists horsegpt.settings_snapshots;
drop table if exists horsegpt.setting_definitions;
