// Dev-only sample data for the People screens (shared ownership and roles), used by mock-supabase.mjs.
// All names are made up for the mock-ups (Cedar Draw, Twin Pines, Dana R., Jess M. ...): no real people.
//   GET /__r5?mode=normal|empty|fail   switch the sample data (empty: nobody listed; fail: People reads error)
//   GET /__r5?mode=before             Doc before the share sale (Cedar Draw 50%, Dana R. 50%), for the chat card
//   GET /__r5?sale=1                   a sale of ACRES OF DOCSANNA is waiting for signatures
import { missing } from "./mock-data-r2.mjs";

const DOC = "5447175";
const TWIN = "50000000-0000-4000-8000-000000000001";
const HIGH = "50000000-0000-4000-8000-000000000002";
const RIDGE = "50000000-0000-4000-8000-000000000003";
const OTHER = "00000000-0000-4000-8000-000000000002";

let mode = "normal";
let sale = false;

const PROFILES = [
  { id: TWIN, kind: "trainer", slug: "twin-pines-training", name: "Twin Pines Training", is_minor: false, owner_id: OTHER, about: "Sample training business for the mock-ups.",
    city: "Weatherford", state: "TX", website: null, disciplines: ["Barrel racing"], services: ["Training"], event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
  { id: HIGH, kind: "business", slug: "high-sky-quarter-horses", name: "High Sky Quarter Horses", is_minor: false, owner_id: OTHER, about: null,
    city: null, state: null, website: null, disciplines: [], services: [], event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
  { id: RIDGE, kind: "farm", slug: "sample-ridge-ranch", name: "Sample Ridge Ranch", is_minor: false, owner_id: OTHER, about: null,
    city: "Abilene", state: "TX", website: null, disciplines: [], services: [], event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
];

const line = (id, o) => ({
  id, party_kind: "person", slug: null, detail: null, share_pct: null, joint_no_split: false, access: "Can view", is_primary: false, status: "active",
  confidence: "confirmed", source: "invite", on_horsegpt: true, starts_on: "2026-01-09", ends_on: null, invite_expires_at: null, is_me: false, ...o,
});
const L = (n) => `60000000-0000-4000-8000-00000000000${n}`;
const DOC_LINES = [
  line(L(1), { name: "Cedar Draw Performance Horses LLC", party_kind: "business", slug: "cedar-draw-performance-horses", role: "owner", share_pct: 50, access: "Full owner", is_primary: true, confidence: "papers_on_file", source: "claim" }),
  line(L(2), { name: "Dana R.", role: "owner", share_pct: 30, access: "Full owner", is_me: true }),
  line(L(3), { name: "Jess M.", role: "owner", share_pct: 20, access: "Full owner", status: "invited", invite_expires_at: "2027-01-15T00:00:00Z", starts_on: "2026-12-16" }),
  line(L(4), { name: "Twin Pines Training", party_kind: "business", slug: "twin-pines-training", role: "trainer", access: "Can add records", starts_on: "2026-03-02" }),
  line(L(5), { name: "Sam K.", role: "rider", detail: "barrels", access: "Can add records", starts_on: "2026-02-20" }),
  line(L(6), { name: "Cedar Draw Ranch", party_kind: "business", role: "lives_at", access: "Can add records", starts_on: "2026-01-09" }),
  line(L(7), { name: "High Sky Quarter Horses", party_kind: "business", slug: "high-sky-quarter-horses", role: "breeder", source: "upload", on_horsegpt: false, confidence: "papers_on_file" }),
  line(L(8), { name: "Sample Hill Farm", party_kind: "business", role: "owner", status: "ended", ends_on: "2026-01-09", starts_on: "2019-05-01" }),
];
const TWIN_LINES = [
  line(L(1).replace("6000", "6100"), { name: "Lee T.", role: "owner", access: "Full owner", is_primary: true, detail: null, confidence: "verified" }),
  line(L(2).replace("6000", "6100"), { name: "Morgan O.", role: "manager", detail: "Assistant trainer", access: "Can edit" }),
  line(L(3).replace("6000", "6100"), { name: "Avery V.", role: "staff", detail: "Barn staff", access: "Can add records" }),
];

const STATE = (o = {}) => ({ my_access: "Full owner", my_line_id: null, claimed: true, frozen: false, lease_open: false, lien_on_file: true, cooldown_until: null, ...o });

const HISTORY = [
  { id: "h1", at: "2026-12-17T15:00:00Z", action: "accepted", actor_name: "Jess M.", subject_name: "Jess M.", role: "owner", share_before: 0, share_after: 20, approved_by: ["Dana R.", "Cedar Draw"], has_document: true, note: "bill of sale attached" },
  { id: "h2", at: "2026-12-16T15:00:00Z", action: "change_sent", actor_name: "Dana R.", subject_name: "Dana R.", role: "owner", share_before: 50, share_after: 30, approved_by: null, has_document: false, note: null },
  { id: "h3", at: "2026-03-02T15:00:00Z", action: "accepted", actor_name: "Lee T.", subject_name: "Twin Pines Training", role: "trainer", share_before: null, share_after: null, approved_by: null, has_document: false, note: "accepted by Lee T. for Twin Pines" },
  { id: "h4", at: "2026-02-20T15:00:00Z", action: "listed", actor_name: "Dana R.", subject_name: "Sam K.", role: "rider", share_before: null, share_after: null, approved_by: null, has_document: false, note: "allowed by Sam's parent" },
  { id: "h5", at: "2026-01-09T16:00:00Z", action: "breeder_set", actor_name: null, subject_name: "High Sky Quarter Horses", role: "breeder", share_before: null, share_after: null, approved_by: null, has_document: true, note: "from upload" },
  { id: "h6", at: "2026-01-09T15:00:00Z", action: "claimed", actor_name: "Cedar Draw", subject_name: "Cedar Draw", role: "owner", share_before: null, share_after: null, approved_by: null, has_document: true, note: "papers matched the registry record" },
];

const in2days = () => new Date(Date.now() + 2 * 86_400_000 + 3_600_000).toISOString();
const NEEDS = () => [
  { id: "n1", kind: "invite", page_kind: "animal", page_ref: DOC, page_name: "Doc", from_name: "Dana R.", subject_name: null, for_name: null, role: "owner", access: "Full owner", share_pct: 20, message: null, answer_by: null },
  { id: "n2", kind: "parent", page_kind: "animal", page_ref: DOC, page_name: "Doc", from_name: "Dana R.", subject_name: "Sam", for_name: null, role: "rider", access: "Can add records", share_pct: null, message: null, answer_by: null },
  { id: "n3", kind: "access_request", page_kind: "profile", page_ref: "cedar-draw-performance-horses", page_name: "Cedar Draw Ranch", from_name: "Rae B.", subject_name: null, for_name: null, role: "manager", access: "Can edit", share_pct: null, message: "I'm the new barn manager", answer_by: in2days() },
  { id: "n4", kind: "business_invite", page_kind: "animal", page_ref: DOC, page_name: "Doc", from_name: "Dana R.", subject_name: null, for_name: "Twin Pines Training", role: "trainer", access: "Can add records", share_pct: null, message: null, answer_by: null },
];

const SALE = [
  ["Cedar Draw Performance Horses LLC", "business", "seller", 50, "yes"],
  ["Dana R.", "person", "seller", 30, "yes"],
  ["Jess M.", "person", "seller", 20, null],
  ["Red Mesa Barrel Horses", "business", "buyer", null, null],
].map(([name, party_kind, side, share_before, decision]) => ({
  change_id: "70000000-0000-4000-8000-000000000001", kind: "sale", date_of_sale: "2027-01-04", status: "waiting", sold_pct: 100,
  party_kind, name, side, share_before, share_after: side === "buyer" ? 100 : 0, must_sign: true, decision,
}));

const PARTIES = [
  { party_id: "80000000-0000-4000-8000-000000000001", name: "Twin Pines Training", kind: "business", slug: "twin-pines-training", detail: "Trainer · Weatherford, TX" },
  { party_id: "80000000-0000-4000-8000-000000000002", name: "Red Mesa Barrel Horses", kind: "business", slug: null, detail: "Business" },
  { party_id: "80000000-0000-4000-8000-000000000003", name: "Taylor P.", kind: "person", slug: null, detail: "Member" },
];

const HORSES = [
  { horse_ref: DOC, name: "ACRES OF DOCSANNA", call_name: "Doc", role: "trainer", status: "active", ends_on: null, added_by_name: "Cedar Draw" },
  { horse_ref: "a-11111111-1111-4111-8111-000000000003", name: "Pepper", call_name: null, role: "trainer", status: "active", ends_on: null, added_by_name: null },
  { horse_ref: "a-11111111-1111-4111-8111-000000000004", name: "Tuff", call_name: null, role: "lessee", status: "active", ends_on: "2026-12-31", added_by_name: null },
];

const READS = new Set(["people_lines", "people_page_state", "people_history", "people_needs_me", "ownership_change_open", "party_search", "business_horses"]);
const WRITES = new Set(["people_invite", "people_answer", "people_set_access", "people_make_primary", "people_remove", "people_cancel_invite",
  "ownership_change_propose", "ownership_change_cancel", "page_claim", "access_request_send"]);

export function controlR5(url) {
  if (url.searchParams.has("mode")) mode = url.searchParams.get("mode");
  if (url.searchParams.has("sale")) sale = url.searchParams.get("sale") === "1";
  return { mode, sale };
}

export function rpcR5(name, body) {
  if (WRITES.has(name)) return name === "people_remove" ? "removed" : null;
  if (!READS.has(name)) return undefined;
  if (mode === "fail" && name !== "people_page_state") return { __error: "sample failure" };
  const page = body.p_page;
  const empty = mode === "empty";
  switch (name) {
    case "people_lines":
      if (empty) return [];
      if (mode === "before" && page === DOC) return DOC_LINES.filter((l) => l.name !== "Jess M.").map((l) => (l.name === "Dana R." ? { ...l, share_pct: 50 } : l));
      return page === DOC ? DOC_LINES : page === TWIN ? TWIN_LINES : [];
    case "people_page_state":
      return [page === HIGH ? STATE({ claimed: false, my_access: null }) : page === RIDGE ? STATE({ frozen: true, my_access: null }) : STATE({ lien_on_file: page === DOC })];
    case "people_history": return empty ? [] : page === DOC ? HISTORY : [];
    case "people_needs_me": return empty ? [] : NEEDS();
    case "ownership_change_open": return sale && page === DOC ? SALE : [];
    case "party_search": { const q = String(body.p_q ?? "").toLowerCase(); return PARTIES.filter((p) => p.name.toLowerCase().includes(q)); }
    case "business_horses": return empty ? [] : body.p_profile === TWIN ? HORSES : [];
    default: return missing;
  }
}

// Profiles for these screens, and Doc's call name on the registry horse.
export function restR5(table, url) {
  if (table === "profiles") {
    const slug = (url.searchParams.get("slug") ?? "").replace(/^eq\./, "");
    const hit = PROFILES.filter((p) => p.slug === slug);
    return hit.length ? hit : undefined;
  }
  if (table === "animals" && url.searchParams.get("registry_ref") === `eq.${DOC}` && url.searchParams.get("select") === "barn_name") return [{ barn_name: "Doc" }];
  return undefined;
}
