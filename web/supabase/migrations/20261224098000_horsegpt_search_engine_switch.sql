-- One Admin switch for search engines, off to start. Additive. Undo: supabase/undo/UNDO_20261224098000_horsegpt_search_engine_switch.sql
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('seo_indexing_enabled', false, false, 'Let search engines list the public pages: home, help, privacy, terms and legal. Off: they are told to stay out.')
on conflict (key) do nothing;
