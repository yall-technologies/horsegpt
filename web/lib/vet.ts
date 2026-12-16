// Vet practice tools: what a vet can log on a horse that was shared with them, as care records in the health area.
// Pure (no imports) so the unit tests can run it. The app kinds are the ones the owner's care page already shows in its Vet tab
// (lib/care-kinds.ts): "vet_visit" and "medication" (saved as medication_dose).

export type VisitType = "exam" | "treatment" | "medicine";
export const VISIT_TYPES: { key: VisitType; label: string; kind: "vet_visit" | "medication"; about: string }[] = [
  { key: "exam", label: "Exam", kind: "vet_visit", about: "What you checked and found." },
  { key: "treatment", label: "Treatment", kind: "vet_visit", about: "What you did, with the product and dose if you used one." },
  { key: "medicine", label: "Medicine given", kind: "medication", about: "A drug given or sent home, with the dose." },
];
export const isVisitType = (s: unknown): s is VisitType => VISIT_TYPES.some((t) => t.key === s);

/** The record title the owner sees on the care page: "Exam", "Treatment: Banamine", "Medicine: Bute paste". */
export function visitTitle(type: VisitType, product: string | null, headline: string | null): string {
  const base = VISIT_TYPES.find((t) => t.key === type)!.label.replace(" given", "");
  const tail = (headline?.trim() || product?.trim() || "").slice(0, 100);
  return tail ? `${base}: ${tail}` : base;
}

// Health-area kinds shown as "visits" (database kinds).
export const VISIT_DB_KINDS = ["vet_visit", "medication_dose", "illness", "injury", "therapy", "xray"];

/** A short default line for a bill: "Exam: lameness work-up (Mar 3)". */
export function billLine(title: string, dateWords: string): string {
  return `${title || "Vet visit"} (${dateWords})`.slice(0, 200);
}

/** The words for what a share lets this vet do. */
export function accessWords(canEdit: boolean, canSeeHealth: boolean): string {
  if (!canSeeHealth) return "You can't see health records on this horse yet. Ask the owner to turn that on.";
  return canEdit ? "You can log visits and treatments." : "You can read the health records but not add to them. Ask the owner to let you edit.";
}
