export type BreedingStatus = "booked" | "bred" | "in_foal" | "open" | "lost" | "foaled" | "cancelled";
export const METHODS = [
  ["live_cover", "Live cover"], ["fresh_cooled", "Fresh cooled (shipped)"], ["frozen", "Frozen"], ["ai_on_farm", "AI on the farm"],
  ["embryo_transfer", "Embryo transfer"], ["icsi", "ICSI"],
] as const;
export type Method = (typeof METHODS)[number][0];
export const methodLabel = (m: string | null | undefined) => METHODS.find(([k]) => k === m)?.[1] ?? "Method not set";
export const isMethod = (s: string): s is Method => METHODS.some(([k]) => k === s);

export const STATUS_WORDS: Record<BreedingStatus, string> = {
  booked: "Booked", bred: "Bred, not checked yet", in_foal: "In foal", open: "Open (not in foal)", lost: "Lost the pregnancy",
  foaled: "Foaled", cancelled: "Cancelled",
};

export type Breeding = {
  id: string; season_year: number;
  mare_animal_id: string | null; mare_registry_id: string | null; mare_reg_number?: string | null; mare_name: string | null;
  stallion_animal_id: string | null; stallion_registry_id: string | null; stallion_name: string | null;
  method: Method | null; bred_dates: string[]; status: BreedingStatus;
  checked_on: string | null; due_on: string | null; foaled_on: string | null;
  foal_animal_id: string | null; foal_sex: "filly" | "colt" | "unknown" | null; foal_color: string | null;
  notes: string | null; created_by: string; created_at: string; updated_at?: string;
  recipient_name?: string | null; recipient_animal_id?: string | null; contract_id?: string | null;
  fee_cents?: number | null; fee_paid_cents?: number | null;
  asked_at?: string | null; booking_state?: "waiting" | "accepted" | "declined" | "waitlisted" | "withdrawn" | null;
  booking_answer?: string | null; answered_at?: string | null; rebreed_of?: string | null; breeding_right_id?: string | null;
};

export type BreedingRecord = {
  id: string; animal_id: string; kind: string; occurred_on: string; title: string | null;
  details: Record<string, unknown>; next_due_on: string | null; created_at: string;
};

export type BreedingHorse = { id: string; name: string; barn_name: string | null; sex: string | null; color: string | null; breed: string | null; foal_year: number | null; registry_ref: string | null };
export type StallionDetails = {
  animal_id: string; fee_cents: number | null; fee_year: number | null; fee_note: string | null; station_name: string | null;
  methods: string[]; season: string | null; incentives: string[]; accepting_bookings: boolean;
  about?: string | null; mare_needs?: string | null; shipping_note?: string | null; collection_days?: string[]; order_cutoff_hour?: number | null;
  instant_booking?: boolean; needs_contract?: boolean; offspring_tag_rule?: "anyone" | "approve" | "nobody";
};
