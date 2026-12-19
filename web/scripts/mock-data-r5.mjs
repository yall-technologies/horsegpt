// Dev-only sample data for the People screens (shared ownership and roles), used by mock-supabase.mjs.
// All names are made up for the mock-ups (Cedar Draw, Twin Pines, Dana R., Jess M. ...): no real people.
// Served as the real tables (animal_ties, animal_transfers, horse_links, org_members, profiles, accounts) and the real
// functions (member_card, member_search, team_list, profile_horses, page_search). Owner shares, Primary contact, leases,
// liens, freezes and per-page history are not in the backend, so they aren't in the mock either.
//   GET /__r5?mode=normal|empty|fail   switch the sample data (empty: nobody listed; fail: People reads error)
//   GET /__r5?mode=before             Doc before Jess M. was invited
//   GET /__r5?sale=1                   a hand-over of SAMPLE BRISK ARROW to Red Mesa's owner is waiting
import { setRows } from "./mock-real.mjs";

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
// ---------------------------------------------------------------- the real tables
const DOC_ANIMAL = "20000000-0000-4000-8000-000000000005"; // SAMPLE BRISK ARROW in mock-data-r2.mjs
const FARM = "10000000-0000-4000-8000-000000000001"; // Cedar Draw Performance Horses in mock-data-r2.mjs
const RANCH = "50000000-0000-4000-8000-000000000004";
const HILL = "50000000-0000-4000-8000-000000000005";
const MESA = "50000000-0000-4000-8000-000000000006";
const U = (n) => `90000000-0000-4000-8000-00000000000${n}`;
// Members on these screens (accounts rows): Dana R. is the signed-in sample member.
const MEMBERS = [
  { user_id: "00000000-0000-4000-8000-000000000001", first: "Dana", last: "R.", no: 1024 },
  { user_id: U(1), first: "Jess", last: "M.", no: 2001 },
  { user_id: U(2), first: "Sam", last: "K.", no: 2002 },
  { user_id: U(3), first: "Lee", last: "T.", no: 2003 },
  { user_id: U(4), first: "Morgan", last: "O.", no: 2004 },
  { user_id: U(5), first: "Avery", last: "V.", no: 2005 },
  { user_id: U(6), first: "Taylor", last: "P.", no: 2006 },
  { user_id: U(7), first: "Rae", last: "B.", no: 2007 },
];
const byName = (n) => MEMBERS.find((m) => `${m.first} ${m.last}` === n)?.user_id;
const PAGE_BY_NAME = { "Cedar Draw Performance Horses LLC": FARM, "Twin Pines Training": TWIN, "Cedar Draw Ranch": RANCH, "High Sky Quarter Horses": HIGH, "Sample Hill Farm": HILL };
const PERMISSION = { "Full owner": "manage", "Can edit": "edit", "Can add records": "view", "Can view": "view" };
const STATUS = { active: "active", invited: "pending", ended: "ended" };
const SOURCE = { invite: "user", claim: "user", upload: "upload" };
const page = (id, kind, slug, name, o = {}) => ({ id, kind, slug, name, is_minor: false, owner_id: OTHER, about: null, city: null, state: null, website: null, disciplines: [],
  event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null, claim_status: "claimed", created_at: "2026-01-01T00:00:00Z", ...o });

export function seedR5() {
  const lines = mode === "before" ? DOC_LINES.filter((l) => l.name !== "Jess M.") : DOC_LINES;
  const ties = mode === "empty" ? [] : lines.filter((l) => l.name !== "Dana R.").map((l) => ({
    id: l.id, animal_id: DOC_ANIMAL, party_user_id: l.party_kind === "person" ? byName(l.name) ?? null : null, party_profile_id: l.party_kind === "business" ? PAGE_BY_NAME[l.name] ?? null : null,
    role: l.role, permission: PERMISSION[l.access] ?? "view", status: STATUS[l.status] ?? "active", start_date: l.starts_on, end_date: l.ends_on, source: SOURCE[l.source] ?? "user",
    source_ref: null, visibility: "members", created_by: MEMBERS[0].user_id, created_at: `${l.starts_on}T15:00:00Z`, responded_at: l.status === "invited" ? null : `${l.starts_on}T16:00:00Z` }));
  // The owner's own tie (the backend's trigger makes it).
  if (mode !== "empty") ties.unshift({ id: L(2), animal_id: DOC_ANIMAL, party_user_id: MEMBERS[0].user_id, party_profile_id: null, role: "owner", permission: "manage", status: "active",
    start_date: "2026-01-09", end_date: null, source: "user", source_ref: null, visibility: "members", created_by: MEMBERS[0].user_id, created_at: "2026-01-09T15:00:00Z", responded_at: "2026-01-09T15:00:00Z" });
  return {
    accounts: MEMBERS.map((m) => ({ user_id: m.user_id, first_name: m.first, last_name: m.last, member_no: m.no, status: "active", roles: ["rider"], city: null, residence_state: "TX",
      photo_path: null, created_at: "2026-01-01T00:00:00Z", setup_done_at: "2026-01-01T00:00:00Z" })),
    profiles: [...PROFILES.map((p) => { const { services, ...rest } = p; return { ...rest, claim_status: p.id === HIGH ? "unclaimed" : "claimed", created_at: "2026-01-01T00:00:00Z" }; }),
      page(RANCH, "farm", "cedar-draw-ranch", "Cedar Draw Ranch", { city: "Weatherford", state: "TX" }), page(HILL, "farm", "sample-hill-farm", "Sample Hill Farm"),
      page(MESA, "business", "red-mesa-barrel-horses", "Red Mesa Barrel Horses", { owner_id: U(6) })],
    horse_links: [{ id: "51000000-0000-4000-8000-000000000001", animal_id: DOC_ANIMAL, registry_horse_id: DOC, is_primary: true, matched_by: "registry_ref", created_at: "2026-01-09T15:00:00Z" }],
    animal_ties: ties,
    animal_transfers: sale ? [{ id: "70000000-0000-4000-8000-000000000001", animal_id: DOC_ANIMAL, kind: "offer", from_user: MEMBERS[0].user_id, to_user: U(6), status: "pending",
      sale_date: "2027-01-04", note: "Sale to Red Mesa Barrel Horses", created_by: MEMBERS[0].user_id, created_at: "2026-12-16T15:00:00Z" }] : [],
    org_members: mode === "empty" ? [] : [
      { profile_id: TWIN, user_id: U(4), role: "admin", status: "active", added_by: U(3), created_at: "2026-03-02T15:00:00Z" },
      { profile_id: TWIN, user_id: U(5), role: "staff", status: "active", added_by: U(3), created_at: "2026-03-02T15:00:00Z" },
    ],
  };
}
// Twin Pines belongs to Lee T. (the page owner).
const OWNERS = { [TWIN]: U(3) };
for (const p of PROFILES) if (OWNERS[p.id]) p.owner_id = OWNERS[p.id];

// People reads that fail in mode=fail (the screens' "couldn't load" state).
export const r5Fails = (table) => mode === "fail" && ["animal_ties", "animal_transfers", "org_members"].includes(table);

function reseed() {
  const s = seedR5();
  for (const t of ["animal_ties", "animal_transfers", "horse_links", "org_members"]) setRows(t, s[t]);
}

export function controlR5(url) {
  if (url.searchParams.has("mode")) mode = url.searchParams.get("mode");
  if (url.searchParams.has("sale")) sale = url.searchParams.get("sale") === "1";
  reseed();
  return { mode, sale };
}
