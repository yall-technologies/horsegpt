drop index if exists horsegpt.training_logs_billable_idx;
alter table horsegpt.training_logs drop column if exists riding_for, drop column if exists rate_cents, drop column if exists rate_per, drop column if exists billable;
