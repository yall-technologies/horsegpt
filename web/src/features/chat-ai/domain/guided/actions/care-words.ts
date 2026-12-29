// The words for each kind of care record. Words that fit more than one kind are asked about, never chosen.
type Kind = { pattern: RegExp; kind: string };

export const CARE_WORDS: Kind[] = [
  { pattern: /\b(?:a )?new (?:set of )?shoes\b/, kind: "new_shoes" },
  { pattern: /\b(?:lost|threw|pulled) (?:a |his |her )?shoe\b|\blost shoe\b/, kind: "lost_shoe" },
  { pattern: /\breset(?:ted|s)?\b/, kind: "reset" },
  { pattern: /\btrim(?:med|ming|s)?\b/, kind: "trim" },
  { pattern: /\bcoggins(?: test)?\b/, kind: "coggins" },
  { pattern: /\bhealth (?:cert(?:ificate)?|papers)\b|\bcvi\b/, kind: "health_certificate" },
  { pattern: /\bfecal(?: egg)?(?: count)?\b/, kind: "fecal_count" },
  { pattern: /\b(?:de-?worm(?:ed|ing|er)?|worm(?:ed|ing|er))\b/, kind: "deworm" },
  { pattern: /\b(?:shots?|vaccines?|vaccinated|vaccinations?|boosters?)\b/, kind: "vaccine" },
  { pattern: /\bfloat(?:ed|ing)?(?: (?:his |her )?teeth)?\b|\bteeth (?:were |got )?floated\b/, kind: "float" },
  { pattern: /\bdental (?:exam|check(?:up)?)\b/, kind: "dental_exam" },
  { pattern: /\b(?:vet (?:visit|check(?:up)?|call|exam)|(?:the )?vet (?:came(?: out)?|was (?:out|here))|saw the vet)\b/, kind: "vet_visit" },
  { pattern: /\bx-?rays?\b/, kind: "xray" },
  { pattern: /\b(?:chiro(?:practor)?|massaged?|laser(?: therapy)?|therapy)\b/, kind: "therapy" },
  { pattern: /\bfeed change\b|\b(?:changed|switched) (?:his |her |the )?(?:feed|grain|hay)\b/, kind: "feed_change" },
  { pattern: /\bsupplements?\b/, kind: "supplement" },
  { pattern: /\b(?:medication|meds|medicine|antibiotics?)\b/, kind: "medication" },
  { pattern: /\b(?:lame(?:ness)?|injur(?:y|ed))\b/, kind: "injury" },
  { pattern: /\b(?:illness|sick|colic(?:ked)?|fever|abscess)\b/, kind: "illness" },
];

/** Loose words: each may stand for any of its kinds. `ask` is the question when nothing narrows it. */
export const LOOSE_WORDS: { pattern: RegExp; kinds: string[]; ask: string }[] = [
  { pattern: /\b(?:farrier|shod|shoes|shoeing|(?:feet|hooves) (?:done|trimmed))\b/, kinds: ["trim", "reset", "new_shoes", "lost_shoe"], ask: "Was it a trim, a reset or new shoes?" },
  { pattern: /\b(?:teeth|dental|dentist)\b/, kinds: ["float", "dental_exam"], ask: "Were the teeth floated, or was it a dental exam?" },
  { pattern: /\bvet\b/, kinds: ["vet_visit"], ask: "" },
];

/** Named medicines: the word, and the kind it belongs to. */
export const PRODUCTS: { pattern: RegExp; kind: string }[] = [
  { pattern: /\b(?:ivermectin|moxidectin|fenbendazole|pyrantel|praziquantel|panacur|zimecterin(?: gold)?|quest(?: plus)?|strongid)\b/, kind: "deworm" },
  { pattern: /\b(?:west nile|rabies|tetanus|rhino|flu\/rhino|flu|ewt|strangles|4-way|5-way)\b/, kind: "vaccine" },
  { pattern: /\b(?:bute(?: paste)?|banamine(?: paste)?|equioxx|previcox|dex)\b/, kind: "medication" },
];

export const hasCareWord = (low: string, loose = true): boolean =>
  [...CARE_WORDS, ...PRODUCTS, ...(loose ? LOOSE_WORDS : [])].some((w) => w.pattern.test(low));
