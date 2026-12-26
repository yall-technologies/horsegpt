// Named medicine series (loading courses) that fill in the "start a medicine plan" form. They only fill in boxes:
// every number comes from the product label or the FDA rule named in SOURCES. A vet can and will change them.

export type Source = { id: string; label: string; url: string; supports: string; checked: string };

export const FOLLOW_VET = "These are label doses, not advice for your horse. Follow your vet. A template only fills in the form: change anything your vet says differently.";

export const SOURCES: Source[] = [
  { id: "adequan-fda", label: "FDA approval summary, Adequan i.m. (polysulfated glycosaminoglycan)", url: "https://animaldrugsatfda.fda.gov/adafda/app/search/public/document/downloadFoi/2487", supports: "500 mg into the muscle every 4 days for 28 days (7 injections)", checked: "checked 2026-12-16 (1989 approval summary: confirm against the current label)" },
  { id: "adequan-maker", label: "Adequan i.m. dosing and administration (maker's page)", url: "https://www.adequan.com/Dosing-and-Administration", supports: "one 500 mg injection every 4 days for 7 doses; repeat at the vet's discretion", checked: "checked 2026-12-16" },
  { id: "legend", label: "Legend injection label (hyaluronate sodium), Drugs.com Vet", url: "https://www.drugs.com/vet/legend-injection-can.html", supports: "4 mL (40 mg) into the vein, repeated at weekly intervals for a total of three treatments", checked: "checked 2026-12-16" },
  { id: "pentosan-cfr", label: "21 CFR 522.1704 pentosan polysulfate sodium (FDA, Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/21/522.1704", supports: "3 mg per kg into the muscle once weekly for 4 weeks, 4 doses total", checked: "checked 2026-12-16" },
  { id: "regumate", label: "Regu-Mate (altrenogest) label, Drugs.com Vet", url: "https://www.drugs.com/vet/regu-mate-altrenogest.html", supports: "1 mL per 110 lb (0.044 mg/kg) by mouth once a day for 15 days in a row; human handling warning", checked: "checked 2026-12-16" },
  { id: "equioxx", label: "Equioxx oral paste (firocoxib) label, Drugs.com Vet", url: "https://drugs.com/vet/equioxx-oral-paste.html", supports: "0.1 mg/kg (0.045 mg/lb) by mouth once a day for up to 14 days; toxicity seen past 30 days", checked: "checked 2026-12-16" },
  { id: "bute-paste", label: "Phenylbutazone paste for horses label, Drugs.com Vet", url: "https://drugs.com/vet/phenylbutazone-paste-for-horses.html", supports: "1 to 2 g per 500 lb a day, not over 4 g a day; higher first 48 hours then lower; re-evaluate after 5 days. No fixed taper on the label", checked: "checked 2026-12-16" },
];

export type MedTemplate = {
  key: string; name: string; drug: string; route: "oral" | "im" | "iv" | "sq" | "topical" | "joint" | "eye" | "other";
  /** A fixed amount per dose from the label, or null when the label doses by body weight. */
  dose: number | null; unit: string | null; doses: number; everyHours: number;
  /** What the label says, in plain words (shown on the form and saved in the plan's notes). */
  label: string; warning: string | null; sources: string[];
  /** Key into the withdrawal table, when a competition rule is known. */
  withdrawalKey: string | null;
  /** Where Admin's list says this comes from. */
  source?: { label: string; url: string | null; checkedOn: string | null } | null;
};

export const MED_TEMPLATES: MedTemplate[] = [
  { key: "adequan", name: "Adequan i.m. series", drug: "Adequan i.m.", route: "im", dose: 500, unit: "mg", doses: 7, everyHours: 96,
    label: "Label: 500 mg into the muscle every 4 days, 7 doses (28 days).", warning: null, sources: ["adequan-fda", "adequan-maker"], withdrawalKey: null },
  { key: "legend", name: "Legend series", drug: "Legend", route: "iv", dose: 40, unit: "mg", doses: 3, everyHours: 168,
    label: "Label: 40 mg (4 mL) into the vein, once a week, 3 treatments in all. Given by a vet.", warning: null, sources: ["legend"], withdrawalKey: null },
  { key: "pentosan", name: "Pentosan series", drug: "Pentosan (Zycosan)", route: "im", dose: null, unit: "mg", doses: 4, everyHours: 168,
    label: "Label: 3 mg per kg of body weight (1.4 mg per lb) into the muscle once a week, 4 doses. Work out the amount with your vet.", warning: null, sources: ["pentosan-cfr"], withdrawalKey: null },
  { key: "regumate", name: "Regu-Mate course", drug: "Regu-Mate (altrenogest)", route: "oral", dose: null, unit: "mL", doses: 15, everyHours: 24,
    label: "Label: 1 mL per 110 lb of body weight by mouth once a day for 15 days in a row.",
    warning: "Not for people. Pregnant women should not handle it. It soaks through skin: wear nitrile, vinyl or neoprene gloves (latex does not protect).", sources: ["regumate"], withdrawalKey: null },
  { key: "equioxx", name: "Equioxx paste course", drug: "Equioxx (firocoxib)", route: "oral", dose: null, unit: "mg", doses: 14, everyHours: 24,
    label: "Label: 0.1 mg per kg (0.045 mg per lb) by mouth once a day, up to 14 days. Past 30 days it can be toxic.", warning: null, sources: ["equioxx"], withdrawalKey: null },
  { key: "bute", name: "Bute paste: first 5 days", drug: "Bute (phenylbutazone)", route: "oral", dose: null, unit: "g", doses: 5, everyHours: 24,
    label: "Label: 1 to 2 g per 500 lb a day, never over 4 g a day. Higher for the first 48 hours, then lower. Re-evaluate after 5 days. The label has no fixed taper, so your vet sets the amounts: change the amount on each day after you save.", warning: null, sources: ["bute-paste"], withdrawalKey: "phenylbutazone" },
];

export const templateByKey = (k: string | null | undefined, list: MedTemplate[] = MED_TEMPLATES) => list.find((t) => t.key === k) ?? null;
export const sourcesFor = (t: MedTemplate) => SOURCES.filter((s) => t.sources.includes(s.id));

/** Form values for a template (strings, as a form wants them). */
export function templateDefaults(t: MedTemplate) {
  return {
    drug: t.drug, dose: t.dose != null ? String(t.dose) : "", unit: t.unit ?? "", route: t.route, doses: String(t.doses), every: String(t.everyHours),
    notes: `${t.label}${t.warning ? ` ${t.warning}` : ""}`.slice(0, 900),
  };
}
