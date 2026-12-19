// Shapes of published results rows (phone-safe: types only).
export type Src = "equine" | "barrel" | "prca";
export type Kind = "horse" | "rider";
export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; offline: boolean };

export type FindHit = { kind: Kind; src: Src; ref: string; name: string; detail: string | null; results: number | null; money: number | null };
export type ResultLine = {
  event_date: string | null; event_name: string | null; event_src: Src | null; event_ref: string | null; city: string | null; state: string | null;
  class_name: string | null; discipline: string | null; go_round: string | null; place: string | null; time_sec: number | null; score: number | null;
  money: number | null; horse: string | null; horse_ref: string | null; rider: string | null; rider_ref: string | null; sire: string | null;
  source_label: string | null; source_url: string | null;
};
export type EventHit = {
  src: Src; ref: string; name: string; start_date: string | null; end_date: string | null; city: string | null; state: string | null;
  discipline: string | null; results: number | null; money: number | null; source_url: string | null;
};
export type EventHead = EventHit & { venue: string | null };
export type Placing = {
  class_name: string | null; go_round: string | null; place: string | null; place_n: number | null; horse: string | null; horse_ref: string | null;
  rider: string | null; rider_ref: string | null; time_sec: number | null; score: number | null; money: number | null; source_url: string | null;
};
export type Board = { board: string; seasons: number[]; rows: number };
export type Standing = { rank: number; kind: Kind; src: Src; ref: string | null; name: string; detail: string | null; money: number | null; results: number | null };
export type WpraSeason = { season: number; money: number | null; official: boolean; our_sum: number | null; rank: number | null; results: number | null };
export type PrcaSeason = { season: number; event_code: string; official: number | null; rank: number | null; our_sum: number | null; inferred: number | null; rodeos: number | null };
export type PrcaSum = { ref: string; our_sum: number; inferred: number; rodeos: number; official: number };
export type Discipline = { id: string; name: string; family: string; results: number; events: number; first_year: number | null; last_year: number | null };
export type Program = { slug: string; name: string; years: string[] | null; fee_items: number; events: number; payouts: number };
export type ProgramItem = { kind: "fee" | "event"; year: string | null; label: string | null; amount: string | null; due: string | null; detail: string | null; source_url: string | null };
export type Sale = {
  horse: string | null; sire: string | null; dam: string | null; sex: string | null; price: string | null; currency: string | null; status: string | null;
  sale_name: string | null; sale_date: string | null; hip: string | null; consignor: string | null; buyer: string | null; source_label: string; source_url: string | null;
};
export type Progeny = { horse: string; src: Src; ref: string; discipline: string | null; dam: string | null; results: number; money: number | null; best_place: number | null; last_date: string | null };
export type Payout = {
  program: string | null; year: string | null; event: string | null; class_name: string | null; place: string | null; horse: string | null; rider: string | null;
  sire: string | null; dam: string | null; owner: string | null; time_or_score: string | null; payout: string | null; source_url: string | null;
};

export type EventExtra = {
  platform: string | null;
  details: {
    name: string | null; venue: string | null; venue_address: string | null; arena: string | null; producer: string | null; association: string | null;
    start_date: string | null; end_date: string | null; city: string | null; state: string | null; total_entries: string | null; added_money: string | null;
    entry_fee: string | null; total_paid_out: string | null; num_classes: string | null; source_url: string | null;
  } | null;
  horses: { horse_key: string; reg_no: string | null; sire: string | null; dam: string | null; dam_sire: string | null; owner: string | null; breeder: string | null }[];
  riders: { rider_key: string; hometown: string | null; member_no: string | null }[];
  points?: { rider_key: string; time_sec: number | null; points: number | string }[];
};
// Added Dec 19 (registry 20261219_statbook_event_run_extras.sql): producer, website, place, registered, division, pedigree.
export type EventMore = {
  details: {
    name: string | null; producer: string | null; producer_website: string | null; venue: string | null; city: string | null; state: string | null;
    dates_text: string | null; start_date: string | null; end_date: string | null; entry_fee: string | null; added_money: string | null;
    source_url: string | null; source: string | null;
  } | null;
  runs: { class_name: string | null; place: string | null; horse_key: string | null; rider_key: string | null; time_sec: number | string | null; registered: boolean | null; division: string | null; go_round: string | null }[];
};
export type HorseMore = {
  pedigree: { sire: string | null; dam: string | null; dam_sire: string | null; breed: string | null; foal_year: number | null; match_method: string | null } | null;
  records: { reg_no: string | null; owner: string | null; breeder: string | null; sire: string | null; dam: string | null; dam_sire: string | null } | null;
};
