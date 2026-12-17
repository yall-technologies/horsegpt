// Test stand-in: the horsegpt_entity_* functions (horses, stallions, mares and people pages). Sample rows only; real horse names
// are public facts, people are the names already in tests/fixtures/results-read.json. Modes: POST /rest/v1/rpc/__entities {"mode":"normal|missing|fail|empty"}.
let mode = "normal";
const H = {
  c0ffee000001: { slug: "c0ffee000001", name: "FAMOUS EFFORT BUG", sex: "G", breed: "Quarter Horse", foal_year: 2014, color: "Bay", sire_slug: "c0ffee000002", dam_slug: null,
    sire_name: "FRENCHMANS GUY", dam_name: "BUGS ONLY MARE", dam_sire_name: "DASH TA FAME", breeder_slug: "c0ffee000011", breeder_name: "PAT BREEDER", results: 217, money: 10237,
    sales: 1, offspring: 0, is_sire: false, is_dam: false, sources: { barrel: ["famous effort bug"] }, first_year: 2018, last_year: 2024 },
  c0ffee000002: { slug: "c0ffee000002", name: "FRENCHMANS GUY", sex: "S", breed: "Quarter Horse", foal_year: 1999, color: "Sorrel", sire_slug: null, dam_slug: null,
    sire_name: "TIVIO DANDY MAN", dam_name: "MISS ANN FRENCH", dam_sire_name: null, breeder_slug: null, breeder_name: null, results: 0, money: null,
    sales: 0, offspring: 1, is_sire: true, is_dam: false, sources: {}, first_year: null, last_year: null },
};
const P = {
  c0ffee000010: { slug: "c0ffee000010", name: "RHONDA BEECHER", roles: ["rider", "owner"], city: "Weatherford", state: "TX", results: 217, money: 10237, horses: 1, sources: { barrel: ["rhonda beecher"] } },
  c0ffee000011: { slug: "c0ffee000011", name: "PAT BREEDER", roles: ["breeder"], city: null, state: "OK", results: 0, money: null, horses: 1, sources: {} },
};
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
    case "horsegpt_entity_offspring": return { code: 200, body: s === "c0ffee000002" ? [{ slug: "c0ffee000001", name: "FAMOUS EFFORT BUG", sex: "G", foal_year: 2014, other_parent_slug: null, other_parent_name: "BUGS ONLY MARE", results: 217, money: 10237 }] : [] };
    case "horsegpt_entity_horse_people": return { code: 200, body: s === "c0ffee000001" ? [
      { role: "rider", slug: "c0ffee000010", name: "RHONDA BEECHER", n: 40, first_date: "2018-05-01", last_date: "2024-05-04" },
      { role: "breeder", slug: "c0ffee000011", name: "PAT BREEDER", n: 1, first_date: null, last_date: null }] : [] };
    case "horsegpt_entity_sales": return { code: 200, body: s === "c0ffee000001" ? [{ sale_name: "Sample Barrel Prospect Sale", sale_date: "2016-10-08", hip: "12", price: 9500, currency: "USD", status: "sold", source_label: "Sale catalog", source_url: "https://sales.example.test/12" }] : [] };
    case "horsegpt_entity_person": return { code: 200, body: P[s] ? [P[s]] : [] };
    case "horsegpt_entity_person_horses": return { code: 200, body: s === "c0ffee000010" ? [{ role: "rider", slug: "c0ffee000001", name: "FAMOUS EFFORT BUG", sex: "G", foal_year: 2014, sire_name: "FRENCHMANS GUY", n: 40, results: 217, money: 10237 }] : [] };
    default: return { code: 404, body: {} };
  }
}
