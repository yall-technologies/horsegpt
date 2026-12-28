// Every box a health record can have beside its date and title. Which boxes a kind shows comes from Admin's health lists;
// what each box is called and how it is typed is here, once, for the add form, the edit form and the record itself.
export type CareFieldType = "text" | "date" | "choice" | "spots";
export type CareFieldSpec = { label: string; hint?: string; type: CareFieldType; required?: boolean; choices?: readonly { value: string; label: string }[] };

const SIDES = [{ value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "both", label: "Both sides" }] as const;
const ROUTES = [
  { value: "im", label: "Shot in the muscle" }, { value: "iv", label: "Into the vein" }, { value: "sq", label: "Under the skin" },
  { value: "nasal", label: "In the nose" }, { value: "oral", label: "By mouth" },
] as const;
// The AAEP lameness scale, 0 to 5.
const GRADES = [
  { value: "0", label: "0: not seen" }, { value: "1", label: "1: hard to see, comes and goes" }, { value: "2", label: "2: hard to see on a straight line, clear in some work" },
  { value: "3", label: "3: seen at a trot every time" }, { value: "4", label: "4: seen at a walk" }, { value: "5", label: "5: barely puts weight on it" },
] as const;

export const CARE_FIELDS = {
  product: { label: "Product or name", hint: "For example: West Nile, Adequan, Purina Strategy", type: "text" },
  lot: { label: "Lot number", hint: "On the vaccine box or the vet's bill", type: "text" },
  givenBy: { label: "Who did it", hint: "Your vet, farrier or you. Business name is fine.", type: "text" },
  dose: { label: "Dose and how often", hint: "For example: 5 ml every 4 days", type: "text" },
  amount: { label: "How much", hint: "For example: 2 flakes, 1 lb, free choice", type: "text" },
  result: { label: "Result", hint: "For example: negative, 250 eggs per gram, 1,150 lb", type: "text" },
  until: { label: "Until", hint: "Last day, if there is one", type: "date" },
  cause: { label: "Why", hint: "For example: colic, yearly checkup, off on the left front", type: "text" },
  hospital: { label: "Clinic or hospital", type: "text" },
  lab: { label: "Lab", type: "text" },
  accession_no: { label: "Number on the paper", hint: "Accession or certificate number", type: "text" },
  maker: { label: "Maker", type: "text" },
  vial_expires: { label: "Vial good until", type: "date" },
  route: { label: "How it was given", type: "choice", choices: ROUTES },
  site: { label: "Where on the horse", hint: "For example: left neck", type: "text" },
  reaction: { label: "Any reaction", hint: "Swelling, fever, hives. Leave empty if none.", type: "text" },
  shoe: { label: "Shoes or trim", hint: "For example: steel fronts, barefoot behind", type: "text" },
  response: { label: "How the horse did after", type: "text" },
  side: { label: "Side", type: "choice", choices: SIDES },
  grade: { label: "Lameness grade", hint: "The vet's 0 to 5 scale", type: "choice", choices: GRADES },
  spots: { label: "Where on the body", type: "spots" },
  findings: { label: "Notes", hint: "What was found or done", type: "text" },
} as const satisfies Record<string, CareFieldSpec>;

export type CareField = keyof typeof CARE_FIELDS;
export const isCareField = (k: string): k is CareField => Object.hasOwn(CARE_FIELDS, k);

/** What a lab can say about a Coggins, in the one set of words every form uses. */
export const COGGINS_RESULTS = ["Negative", "Positive", "Waiting on the lab"] as const;
const COGGINS_RESULT: CareFieldSpec = { label: "Result", hint: "What the lab said", type: "choice", required: true, choices: COGGINS_RESULTS.map((r) => ({ value: r, label: r })) };

/** How a box is typed. A Coggins result is picked, never typed: whether the horse may travel hangs on it. */
export const fieldSpec = (k: CareField, kind?: string): CareFieldSpec => (kind === "coggins" && k === "result" ? COGGINS_RESULT : CARE_FIELDS[k]);

/** What a saved value says to a person: the choice's words, not its short code. */
export function fieldWords(k: CareField, value: string): string {
  return fieldSpec(k).choices?.find((c) => c.value === value)?.label ?? value;
}
