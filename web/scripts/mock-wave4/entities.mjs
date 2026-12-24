// Test stand-in: the horsegpt_entity_* functions (horses, stallions, mares and people pages). Sample rows only; real horse names
// are public facts, people are the made-up names in tests/fixtures/results-read.json. Modes: POST /rest/v1/rpc/__entities {"mode":"normal|missing|fail|empty"}.
let mode = "normal";
const H = {
  c0ffee000001: { slug: "c0ffee000001", name: "SAMPLE QUICK DASH", sex: "G", breed: "Quarter Horse", foal_year: 2014, color: "Bay", sire_slug: "c0ffee000002", dam_slug: null,
    sire_name: "SAMPLE RUSTY DRIFTER", dam_name: "SAMPLE AMBER BLAZE", dam_sire_name: "SAMPLE IRON BLAZE", breeder_slug: "c0ffee000011", breeder_name: "PAT BREEDER", results: 217, money: 10237,
    sales: 1, offspring: 0, is_sire: false, is_dam: false, sources: { barrel: ["sample quick dash"] }, first_year: 2018, last_year: 2024 },
  c0ffee000002: { slug: "c0ffee000002", name: "SAMPLE RUSTY DRIFTER", sex: "S", breed: "Quarter Horse", foal_year: 1999, color: "Sorrel", sire_slug: null, dam_slug: null,
    sire_name: "SAMPLE QUIET HOLLOW", dam_name: "SAMPLE HIGH FALCON", dam_sire_name: null, breeder_slug: null, breeder_name: null, results: 0, money: null,
    sales: 0, offspring: 1, is_sire: true, is_dam: false, sources: {}, first_year: null, last_year: null },
};
const P = {
  c0ffee000010: { slug: "c0ffee000010", name: "TESSA QUILLAN", roles: ["rider", "owner"], city: "Weatherford", state: "TX", results: 217, money: 10237, horses: 1, sources: { barrel: ["tessa quillan"] } },
  c0ffee000011: { slug: "c0ffee000011", name: "PAT BREEDER", roles: ["breeder"], city: null, state: "OK", results: 0, money: null, horses: 1, sources: {} },
  c0ffee000014: { slug: "c0ffee000014", name: "WREN SAMPLETON", roles: ["rider"], city: null, state: "TX", results: 120, money: 9000, horses: 0, sources: { barrel: ["wren sampleton", "wren mockley"] } },
};
const PAIRS = [{ kind: "person", slug_a: "c0ffee000010", name_a: "TESSA QUILLAN", results_a: 217, money_a: 10237, slug_b: "c0ffee000013", name_b: "T QUILLAN", results_b: 14, money_b: 310,
  reason: "Same last name and first letter", score: 0.7, status: "open", decided_by: null, decided_at: null, horses: 0, checks: 3, horse_names: null, held_back: "Fewer than 10 of the same checks",
  total: 1 }];
const JOINS = [{ slug: "c0ffee000012", name: "TESSA QUILLAN-SAMPLE", main_slug: "c0ffee000010", main_name: "TESSA QUILLAN", reason: "Maiden and married name", horses: 1, checks: 12,
  changed_by: "nightly", changed_at: "2026-12-23T09:50:00Z", total: 1 }];
const ASK = { mine: "c0ffee000001", other: "c0ffee000003", name: "SAMPLE QUICK DASH", my_results: 217, other_results: 9, other_riders: "WREN SAMPLETON", first_year: 2019, last_year: 2021, score: 0.77 };
const RIDES = { c0ffee000001: "c0ffee000010" };
const hit = (h) => ({ kind: h.is_sire ? "stallion" : "horse", slug: h.slug, name: h.name, detail: [h.breed, h.foal_year].filter(Boolean).join(" · "), results: h.results, money: h.money });
const phit = (p) => ({ kind: "person", slug: p.slug, name: p.name, detail: [p.roles.join(", "), p.state].filter(Boolean).join(" · "), results: p.results, money: p.money });

export function registry(name, body) {
  if (name === "__entities") { mode = body.mode ?? "normal"; return { code: 200, body: { mode } }; }
  if (!name.startsWith("horsegpt_entity_")) return undefined;
  if (mode === "fail") return { code: 500, body: { message: "sample failure" } };
  if (mode === "missing") return { code: 404, body: { code: "PGRST202", message: `Could not find the function ${name}` } };
  if (mode === "empty") return { code: 200, body: [] };
  const s = body.p_slug;
  switch (name) {
    case "horsegpt_entity_search": {
      const q = String(body.p_q ?? "").trim().toLowerCase();
      const k = body.p_kind;
      const all = [...Object.values(H).map(hit), ...Object.values(P).map(phit)]
        .filter((x) => x.name.toLowerCase().startsWith(q) && (!k || x.kind === k || (k === "person" && x.kind === "person")));
      return { code: 200, body: all };
    }
    case "horsegpt_entity_stats": return { code: 200, body: [{ kind: "horse", total: 1284331 }, { kind: "stallion", total: 40210 }, { kind: "mare", total: 310550 }, { kind: "person", total: 152004 }] };
    case "horsegpt_entity_horse": return { code: 200, body: H[s] ? [H[s]] : [] };
    case "horsegpt_entity_offspring": return { code: 200, body: s === "c0ffee000002" ? [{ slug: "c0ffee000001", name: "SAMPLE QUICK DASH", sex: "G", foal_year: 2014, other_parent_slug: null, other_parent_name: "SAMPLE AMBER BLAZE", results: 217, money: 10237 }] : [] };
    case "horsegpt_entity_horse_people": return { code: 200, body: s === "c0ffee000001" ? [
      { role: "rider", slug: "c0ffee000010", name: "TESSA QUILLAN", n: 40, first_date: "2018-05-01", last_date: "2024-05-04" },
      { role: "breeder", slug: "c0ffee000011", name: "PAT BREEDER", n: 1, first_date: null, last_date: null }] : [] };
    case "horsegpt_entity_sales": return { code: 200, body: s === "c0ffee000001" ? [{ sale_name: "Sample Barrel Prospect Sale", sale_date: "2016-10-08", hip: "12", price: 9500, currency: "USD", status: "sold", source_label: "Sale catalog", source_url: "https://sales.example.test/12" }] : [] };
    case "horsegpt_entity_person": return { code: 200, body: P[s] ? [P[s]] : s === "c0ffee000012" ? [P.c0ffee000010] : [] }; // a joined name answers with its main page
    case "horsegpt_entity_person_horses": return { code: 200, body: s === "c0ffee000010" ? [{ role: "rider", slug: "c0ffee000001", name: "SAMPLE QUICK DASH", sex: "G", foal_year: 2014, sire_name: "SAMPLE RUSTY DRIFTER", n: 40, results: 217, money: 10237 }] : [] };
    case "horsegpt_entity_names": return { code: 200, body: s === "c0ffee000014" ? [
      { what: "name", slug: "c0ffee000015", name: "WREN MOCKLEY", reason: "Maiden and married name", horses: 1, checks: 0, first_year: null, last_year: null }] : s === "c0ffee000010" ? [
      { what: "name", slug: "c0ffee000012", name: "TESSA QUILLAN-SAMPLE", reason: "Maiden and married name", horses: 1, checks: 12, first_year: 2019, last_year: 2023 },
      { what: "listed_with", slug: "c0ffee000011", name: "PAT BREEDER", reason: null, horses: null, checks: null, first_year: null, last_year: null }] : [] };
    case "horsegpt_entity_pairs": return { code: 200, body: PAIRS.filter((p) => p.status === (body.p_status ?? "open") && (!body.p_kind || p.kind === body.p_kind)) };
    case "horsegpt_entity_same_queue": return { code: 200, body: (body.p_people ?? []).includes(RIDES[ASK.mine]) ? [ASK] : [] };
    case "horsegpt_entity_same_answer": {
      if (!(body.p_people ?? []).includes(RIDES[body.p_mine])) return { code: 403, body: { message: "NOT_YOUR_HORSE" } };
      return { code: 200, body: body.p_answer === "same" ? "waiting" : "different" };
    }
    case "horsegpt_entity_joins": return { code: 200, body: JOINS.filter((j) => !body.p_q || `${j.name} ${j.main_name}`.toLowerCase().includes(String(body.p_q).toLowerCase())) };
    default: return { code: 404, body: {} };
  }
}
