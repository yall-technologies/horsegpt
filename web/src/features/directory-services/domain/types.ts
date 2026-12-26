// What the directory's database functions hand back (migrations 20261225190000 to 190500).
import type { BookingStatus } from "@/lib/booking-core";
import type { OpenTime } from "@/lib/booking-core";

export type TermList = "category" | "tag" | "service" | "review_point" | "credential" | "readiness" | "pay" | "unit" | "workbook";
export type Term = { id: string; list: TermList; key: string; label: string; fits: string[]; fields: string[]; sort: number };
export type Rating = { stars: number | null; reviews: number; recommends: number };
export type ReplySpeed = "hour" | "hours" | "day";
export type Accepting = "yes" | "waitlist" | "no";

export type BizService = { id: string; name: string; details: string | null; price_cents: number | null; price_to_cents: number | null; unit: string | null; sort: number; offer_id: string | null };
export type BizOffer = { id: string; title: string; minutes: number; price_cents: number | null };
export type BizPhoto = { id: string; path: string; caption: string | null; url?: string };
export type BizPlace = { id: string; label: string; address: string | null; city: string | null; state: string | null; phone: string | null };
export type BizPaper = { id: string; kind: string; name: string; issuer: string | null; number: string | null; runs_out: string | null; checked: boolean };
export type BizDay = { id: string; day: string; area: string; state: string | null; spots: number | null; note: string | null; asked: number };
export type BizDeal = { id: string; title: string; details: string | null; ends_on: string };
export type BizEdit = { id: string; field: string; said: string; note: string | null; at: string };

export type BizPage = {
  id: string; runs: boolean; claimed: boolean; categories: string[]; tags: string[]; pays: string[]; accepting: Accepting | null; accepting_note: string | null;
  comes_to_you: boolean; area_miles: number | null; area_note: string | null; hours: OpenTime[]; hours_note: string | null; tz: string; open_now: boolean | null;
  since_year: number | null; takes_quotes: boolean; closed: boolean; hidden_facts: string[]; phone: string | null; email: string | null; address: string | null;
  reply: ReplySpeed | null; rating: Rating; saved: boolean; services: BizService[]; offers: BizOffer[]; photos: BizPhoto[]; places: BizPlace[]; papers: BizPaper[];
  days: BizDay[]; deals: BizDeal[];
  // Only the business itself gets these.
  goal?: string | null; goal_count?: number | null; goal_from?: string | null; goal_done?: number | null; replies?: string[]; edits?: BizEdit[];
};
export type BizCard = { ref: string | null; id: string; slug: string; claimed: boolean; accepting: Accepting | null; comes_to_you: boolean; open_now: boolean | null; stars: number | null; reviews: number; reply: ReplySpeed | null; photo: string | null; photo_url?: string };
export type Found = { id: string; slug: string; name: string; page_kind: string; service_kind: string; city: string | null; state: string | null; photo_path: string | null; verified: boolean; about: string | null; miles: number | null; saved: boolean; total: number };
export type MyBusiness = { id: string; name: string; slug: string; page_kind: string; service_kind: string | null; accepting: Accepting | null };

export type QuoteLine = { what: string; qty: number; cents: number };
export type Quote = { id: string; lines: QuoteLine[]; total_cents: number; note: string | null; when_text: string | null; good_until: string; state: "sent" | "accepted" | "declined" | "withdrawn"; sent_at: string; late?: boolean };
export type Ask = {
  id: string; what: string; details: string | null; fits: string | null; readiness: string | null; when_text: string | null; city: string | null; state: string | null; horse_names: string | null; horses: number; photos: string[];
  open_to_all: boolean; state_now: "open" | "hired" | "closed"; closes_at: string; at: string; travel_day: { day: string; area: string } | null; who: string; handle: string | null;
};
export type SentTo = { id: string; name: string; slug: string; state: "sent" | "quoted" | "passed"; seen: boolean; job: string | null; stars: number | null; reviews: number; quote: Quote | null };
export type MyAsk = Ask & { sent_to: SentTo[] };
export type ProAsk = Ask & { mine: { state: "sent" | "quoted" | "passed"; seen_at: string | null } | null; quote: Quote | null; job: string | null; sent_to_us: boolean };
export type JobStage = "yes" | "set" | "doing" | "done" | "paid" | "off";
export type Job = {
  id: string; ask_id: string | null; profile_id: string; what: string; total_cents: number | null; stage: JobStage; set_for: string | null; done_at: string | null; paid_at: string | null; off_by: string | null; no_show: string | null; note: string | null;
  created_at: string; who: string; handle: string | null; business: string; slug: string; runs: boolean; client_ref: string | null; lines: QuoteLine[] | null; reviewed: boolean;
};
export type Client = {
  id: string; name: string; phone: string | null; email: string | null; place: string | null; gate_note: string | null; note: string | null; every_weeks: number | null; gone_at: string | null; member: boolean; handle: string | null;
  last_on: string | null; next_on: string | null; visits: number; horses: string[]; named: { id: string; name: string }[];
};
export type Visit = { id: string; business: string; slug: string; kind: string; animal_id: string | null; horse_name: string; visit_on: string; answers: Record<string, string>; photos: string[]; next_on: string | null; shared_at: string | null; kept_at: string | null };

export type Review = {
  id: string; who: string; handle: string | null; mine: boolean; stars: number; points: Record<string, number>; recommends: boolean; body: string | null; what: string | null; photos: string[]; reply: string | null; replied_at: string | null;
  at: string; edited: boolean; hidden: boolean; used: boolean; known: boolean;
};
export type ReviewPoints = { points: Record<string, number>; spread: Record<string, number>; friends: number };
export type WantAnswer = { id: string; name: string; slug: string; city: string | null; state: string | null; votes: number; owner_said: boolean; notes: { who: string; note: string }[]; stars: number | null };
export type Want = { id: string; what: string; details: string | null; fits: string | null; city: string | null; state: string | null; at: string; closed: boolean; mine: boolean; who: string; answers: WantAnswer[] };
export type Fave = { fits: string; place: number; id: string; name: string; slug: string; city: string | null; state: string | null; votes: number };
export type SavedSearch = { id: string; name: string; query: string };

export type ComingUp = { kind: "booking" | "job"; at: string; what: string; who: string; horse: string | null; tz: string };
export type Numbers = {
  now: Record<string, number>; before: Record<string, number>; asks_waiting: number; quotes_out: number; quotes_sent: number; quotes_won: number; jobs_open: number; unpaid_cents: number; paid_cents: number; bookings_waiting: number;
  coming_up: ComingUp[]; due: { id: string; name: string; last_on: string | null; next_on: string }[]; rating: Rating; followers: number; reply: ReplySpeed | null;
};

export type BookingRules = {
  yes_at_once: boolean; gap_minutes: number; notice_hours: number; ahead_days: number; cancel_hours: number; again_weeks: number | null; needs_address: boolean; page: string | null; pass_left: number | null; waiting: string[];
  passes?: { id: string; who: string; total: number; used: number; note: string | null; good_until: string | null }[]; clients?: { id: string; name: string }[];
};
export type ChildBooking = { id: string; child: string; title: string; pro: string; starts_at: string; tz: string; status: BookingStatus; address: string | null };
export type BookingExtra = { id: string; address: string | null; late_cancel: boolean; outcome: string | null; by_pass: boolean; page_slug: string | null; page_name: string | null; cancel_hours: number; again_weeks: number | null; reviewed: boolean; handle: string | null };
export type DayOff = { id: string; from_on: string; to_on: string; why: string | null };

export type StaffList = {
  fixes: (BizEdit & { page: string; slug: string })[];
  flags: { id: string; page: string; slug: string; reason: string; note: string | null; stars: number; body: string | null; at: string }[];
  papers: { id: string; page: string; slug: string; name: string; issuer: string | null; number: string; runs_out: string | null; at: string }[];
  words: { id: string; list: TermList; label: string; at: string }[];
  sponsors: { id: string; page: string; slug: string; fits: string | null; state: string | null; starts_on: string; ends_on: string }[];
};
