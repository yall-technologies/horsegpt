-- Undo: payouts stop asking for Face ID. Members would have to link their devices again after a redo.
drop trigger if exists guard_payout_face_id on horsegpt.affiliate_gate2;
drop function if exists horsegpt.guard_payout_face_id();
drop function if exists horsegpt.passkey_proof_use(uuid);
delete from horsegpt.setting_definitions where key in ('payout_face_id', 'payout_face_id_minutes');
delete from horsegpt.system_settings where key in ('payout_face_id', 'payout_face_id_minutes');
delete from core.graph_edges e using ident.things t
 where t.home_table in ('horsegpt.user_passkeys', 'horsegpt.passkey_challenges') and t.thing_uuid in (e.from_uuid, e.to_uuid);
delete from ident.things where home_table in ('horsegpt.user_passkeys', 'horsegpt.passkey_challenges');
delete from core.node_sources where home_table in ('user_passkeys', 'passkey_challenges');
drop table if exists horsegpt.passkey_challenges;
drop table if exists horsegpt.user_passkeys;
