// Canonical ident.things entity_type values. Live rows stay in the database.
export const ENTITY_TYPES = [
  "person", "organization", "team_role", "household_family", "affiliate_node", "animal",
  "herd_or_lot", "breeding_event", "identity_genetic_record", "place_venue", "land_parcel_paddock",
  "equipment_vehicle", "device_sensor", "document_artifact", "health_compliance_cert",
  "contract_legal_waiver", "event_show", "entry_run_result", "post_media_content",
  "task_schedule_trip", "listing_offer_order", "financial_ledger_entry", "smart_link_campaign",
  "crm_subscription_consent",
] as const;

export type EntityType = (typeof ENTITY_TYPES)[number];

export const ENTITY_CHIP_ROLES = [
  "Horse", "Owner", "Rider", "Breeder", "Trainer", "Sire", "Dam", "Producer",
] as const;

export type EntityChipRole = (typeof ENTITY_CHIP_ROLES)[number];

/** Form names for admin-built fields; the action that makes the record reads the answers back by this. */
export const FIELD_INPUT_PREFIX = "field:";
