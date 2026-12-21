-- Restore the prior consent signature grant shape. Claim and follow functions stay in place.
revoke all on function horsegpt.lane1_log_contact_consent(uuid, uuid, text, text, boolean, boolean, boolean, boolean) from service_role;
