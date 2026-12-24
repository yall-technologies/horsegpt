-- An index for each of the 34 links between tables that had none, so removing or looking up the linked row
-- no longer reads the whole table. A link that may be empty skips the empty ones.
-- Undo: supabase/undo/UNDO_20261224206000_horsegpt_link_indexes.sql
create index if not exists animal_disputes_animal_id_link_idx on horsegpt.animal_disputes (animal_id);
create index if not exists animal_liens_animal_id_link_idx on horsegpt.animal_liens (animal_id);
create index if not exists area_suggestion_votes_voter_id_link_idx on horsegpt.area_suggestion_votes (voter_id);
create index if not exists area_suggestions_author_id_link_idx on horsegpt.area_suggestions (author_id);
create index if not exists barn_cameras_animal_id_link_idx on horsegpt.barn_cameras (animal_id) where animal_id is not null;
create index if not exists booking_offers_profile_id_link_idx on horsegpt.booking_offers (profile_id) where profile_id is not null;
create index if not exists event_claims_event_id_link_idx on horsegpt.event_claims (event_id);
create index if not exists event_ticket_orders_ticket_id_link_idx on horsegpt.event_ticket_orders (ticket_id) where ticket_id is not null;
create index if not exists fact_disputes_fact_id_link_idx on horsegpt.fact_disputes (fact_id);
create index if not exists format_profiles_record_type_link_idx on horsegpt.format_profiles (record_type);
create index if not exists goals_animal_id_link_idx on horsegpt.goals (animal_id) where animal_id is not null;
create index if not exists goals_copied_from_link_idx on horsegpt.goals (copied_from) where copied_from is not null;
create index if not exists horse_field_settings_group_key_link_idx on horsegpt.horse_field_settings (group_key);
create index if not exists learn_affiliate_earnings_buyer_id_link_idx on horsegpt.learn_affiliate_earnings (buyer_id) where buyer_id is not null;
create index if not exists legal_requests_submitted_by_link_idx on horsegpt.legal_requests (submitted_by) where submitted_by is not null;
create index if not exists ownership_changes_animal_id_link_idx on horsegpt.ownership_changes (animal_id);
create index if not exists plan_grants_plan_slug_link_idx on horsegpt.plan_grants (plan_slug);
create index if not exists proactive_nudges_trigger_id_link_idx on horsegpt.proactive_nudges (trigger_id);
create index if not exists rider_goals_animal_id_link_idx on horsegpt.rider_goals (animal_id) where animal_id is not null;
create index if not exists rulebook_programs_run_by_link_idx on horsegpt.rulebook_programs (run_by) where run_by is not null;
create index if not exists rulebook_rules_org_id_link_idx on horsegpt.rulebook_rules (org_id) where org_id is not null;
create index if not exists rulebook_rules_program_id_link_idx on horsegpt.rulebook_rules (program_id) where program_id is not null;
create index if not exists sale_events_invoice_id_link_idx on horsegpt.sale_events (invoice_id) where invoice_id is not null;
create index if not exists sale_events_refund_id_link_idx on horsegpt.sale_events (refund_id) where refund_id is not null;
create index if not exists stallion_semen_log_breeding_id_link_idx on horsegpt.stallion_semen_log (breeding_id) where breeding_id is not null;
create index if not exists starter_asks_duplicate_of_link_idx on horsegpt.starter_asks (duplicate_of) where duplicate_of is not null;
create index if not exists starter_asks_proof_run_id_link_idx on horsegpt.starter_asks (proof_run_id) where proof_run_id is not null;
create index if not exists team_join_requests_decided_by_link_idx on horsegpt.team_join_requests (decided_by) where decided_by is not null;
create index if not exists team_seats_subscription_id_link_idx on horsegpt.team_seats (subscription_id);
create index if not exists training_plans_animal_id_link_idx on horsegpt.training_plans (animal_id) where animal_id is not null;
create index if not exists travel_stop_stays_user_id_link_idx on horsegpt.travel_stop_stays (user_id);
create index if not exists user_scope_roles_role_id_link_idx on horsegpt.user_scope_roles (role_id);
create index if not exists waiver_forms_created_by_link_idx on horsegpt.waiver_forms (created_by) where created_by is not null;
create index if not exists waiver_signatures_profile_id_link_idx on horsegpt.waiver_signatures (profile_id);
