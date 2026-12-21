-- Undo Layer 8E health settings and RPCs.
drop function if exists horsegpt.graph_health_check();
drop function if exists horsegpt.graph_claim_invite(uuid);
delete from horsegpt.setting_definitions where key in (
  'graph_max_hops', 'graph_page_size', 'graph_health_alert_drift', 'graph_claim_invite_hours'
);
delete from horsegpt.system_settings where key in (
  'graph_max_hops', 'graph_page_size', 'graph_health_alert_drift', 'graph_claim_invite_hours'
);
delete from horsegpt.feature_flags where key = 'graph_layer_on';
