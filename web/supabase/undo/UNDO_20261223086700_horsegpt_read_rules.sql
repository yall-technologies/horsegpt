-- Undo 20261223086700: puts both read rules back as they were. No rows change.
alter policy ai_specialists_read on horsegpt.ai_specialists
  using ((select auth.uid()) is not null and (owner_only = false or horsegpt.is_admin()));

alter policy paper_field_maps_admin on horsegpt.paper_field_maps
  using (horsegpt.is_admin() or (select auth.uid()) is not null);
