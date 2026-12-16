// Dev-only sample data for the wave R2 screens (horses, profiles, setup, invites, plans), used by mock-supabase.mjs.
// Sample data only: business names and placeholder people, no real members.
const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const FARM_ID = "10000000-0000-4000-8000-000000000001";

const PROFILES = [
  { id: FARM_ID, kind: "farm", slug: "cedar-draw-performance-horses", name: "Cedar Draw Performance Horses", is_minor: false, owner_id: OTHER,
    about: "Sample farm used to show the layout. The owner writes a short note here about the program, stallions, and who to call.\n\nNames and details on this page are placeholders.",
    city: "Weatherford", state: "TX", website: null, disciplines: ["Barrel racing", "Breakaway roping", "Ranch riding"], services: ["Training", "Lessons", "Boarding", "Sale horses"],
    event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
  { id: "10000000-0000-4000-8000-000000000002", kind: "business", slug: "sample-equine-vet-clinic", name: "Sample Equine Vet Clinic", is_minor: false, owner_id: OTHER,
    about: null, city: "Stephenville", state: "TX", website: null, disciplines: [], event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
  { id: "10000000-0000-4000-8000-000000000003", kind: "event", slug: "sample-winter-barrel-series", name: "Sample Winter Barrel Series", is_minor: false, owner_id: OTHER,
    about: null, city: "Abilene", state: "TX", website: null, disciplines: ["Barrel racing"], event_start: null, event_end: null, venue: null, visibility: "members", photo_path: null, hidden_at: null },
  { id: "10000000-0000-4000-8000-000000000004", kind: "trainer", slug: "sample-training-program", name: "Sample Training Program", is_minor: false, owner_id: ME,
    about: null, city: "Weatherford", state: "TX", website: null, disciplines: ["Barrel racing"], event_start: null, event_end: null, venue: null, visibility: "private", photo_path: null, hidden_at: null },
];

const ANIMALS = [
  { id: "20000000-0000-4000-8000-000000000001", owner_id: OTHER, farm_id: FARM_ID, name: "Sample horse one", barn_name: null, breed: "Quarter Horse", sex: "mare", color: "Sorrel", foal_year: 2016, sire: null, dam: null, registry_ref: null, hidden_at: null },
  { id: "20000000-0000-4000-8000-000000000002", owner_id: OTHER, farm_id: FARM_ID, name: "Sample horse two", barn_name: null, breed: "Quarter Horse", sex: "gelding", color: "Bay", foal_year: 2014, sire: null, dam: null, registry_ref: null, hidden_at: null },
  { id: "20000000-0000-4000-8000-000000000003", owner_id: OTHER, farm_id: FARM_ID, name: "Sample horse three with a very long registered name to test wrapping", barn_name: "Goldie", breed: "Quarter Horse", sex: "mare", color: "Palomino", foal_year: 2019, sire: null, dam: null, registry_ref: null, hidden_at: null },
  { id: "20000000-0000-4000-8000-000000000004", owner_id: OTHER, farm_id: FARM_ID, name: "Sample horse four", barn_name: null, breed: "Quarter Horse", sex: "gelding", color: "Chestnut", foal_year: 2012, sire: null, dam: null, registry_ref: null, hidden_at: null },
  { id: "20000000-0000-4000-8000-000000000005", owner_id: ME, farm_id: null, name: "ACRES OF DOCSANNA", barn_name: "Rio", breed: "QUARTER HORSE", sex: "mare", color: "SORREL", foal_year: 2010, sire: null, dam: null, registry_ref: "5447175", hidden_at: null },
  { id: "20000000-0000-4000-8000-000000000006", owner_id: ME, farm_id: null, name: "Sample gelding", barn_name: null, breed: "Paint", sex: "gelding", color: "Bay overo", foal_year: 2018, sire: "Sample Sire", dam: "Sample Dam", registry_ref: null, hidden_at: null },
];

const PEOPLE = [
  { id: "p1", name: "Cedar Draw Performance Horses", kind: "farm", roles: ["owner", "breeder"], slug: "cedar-draw-performance-horses", confirmed: true },
  { id: "p2", name: "Sample Training Program", kind: "trainer", roles: ["trainer", "rider", "agent"], slug: "sample-training-program", confirmed: true },
  { id: "p3", name: "Sample Equine Vet Clinic", kind: "business", roles: ["vet"], slug: "sample-equine-vet-clinic", confirmed: true },
  { id: "p4", name: "Sample Syndicate Partners LLC", kind: "business", roles: ["co_owner", "syndicate"], slug: null, confirmed: false },
];

const INVITES = [
  { id: "i1", email: "sample.friend@example.test", label: "Met at the Ogden barrel race", channel: "text", created_at: "2026-12-10T15:00:00Z", sent_at: "2026-12-10T15:02:00Z", opened_at: "2026-12-11T01:00:00Z", used_at: "2026-12-11T01:05:00Z", status: "used" },
  { id: "i2", email: "a.very.long.email.address.for.testing.wrapping@sample-ranch-and-cattle-company.example.test", label: null, channel: "copy", created_at: "2026-12-14T15:00:00Z", sent_at: "2026-12-14T15:00:00Z", opened_at: null, used_at: null, status: "ok" },
  { id: "i3", email: "sample.trainer@example.test", label: null, channel: "copy", created_at: "2026-11-01T15:00:00Z", sent_at: null, opened_at: null, used_at: null, status: "expired" },
];

const MISSING = Symbol("missing");
export const missing = MISSING;

export function rpcR2(name, body) {
  switch (name) {
    case "horse_people": return body.p_horse_ref === "5447175" ? PEOPLE : [];
    case "profile_people": return body.p_profile === FARM_ID ? PEOPLE.slice(1) : [];
    case "invite_preview": return body.p_code === "sampleInviteCode" ? [{ from_name: "Cedar Draw Performance Horses", email: "rider@example.com" }] : [];
    case "my_invites": return INVITES;
    case "my_invite_counts": return [{ made: 3, sent: 2, opened: 1, joined: 1 }];
    case "invite_chain": return [{ depth: 0, display_name: "Sample Rider", member_no: 1024 }, { depth: 1, display_name: "Sample Inviter", member_no: 12 }, { depth: 2, display_name: "Sample Founder", member_no: 1 }];
    // Not built yet by the backend thread: answer like PostgREST does for a missing function.
    case "horse_health_list": case "horse_results_list": case "horse_files_list":
    case "profile_follow_state": case "follow_profile": case "people_add": case "setup_answers_save": case "my_plan":
      return MISSING;
    default: return undefined;
  }
}

function filter(rows, url) {
  let out = rows;
  for (const [k, v] of url.searchParams) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    const m = /^(not\.)?(eq|is)\.(.*)$/.exec(v);
    if (!m) continue;
    const [, neg, op, val] = m;
    const test = (r) => (op === "is" ? (val === "null" ? r[k] == null : true) : String(r[k]) === val);
    out = out.filter((r) => (neg ? !test(r) : test(r)));
  }
  return out;
}

export function restR2(table, url, method, body) {
  const rows = table === "profiles" ? PROFILES : table === "animals" ? ANIMALS : null;
  if (!rows) return undefined;
  if (method === "POST") {
    const row = { id: crypto.randomUUID(), owner_id: ME, ...(Array.isArray(body) ? body[0] : body) };
    rows.push(row);
    return [row];
  }
  return filter(rows, url);
}
