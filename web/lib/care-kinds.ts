import type { AreaSlug } from "./areas";
import type { CareField } from "./care-fields";

// What kinds of care record exist, which area each belongs to, and which tab of a horse's health page shows it.
// Shared by the add-record form, the health tabs and the helper. CARE_KINDS is the list a new database starts with; the live
// list, with any kind Admin added, comes from the health lists (healthLists in @features/horse-health/server).

export type CareTab = "vet" | "vaccines" | "deworming" | "farrier" | "dental" | "feed" | "files";

export const CARE_TABS: { key: CareTab; label: string; area: AreaSlug; table: string }[] = [
  { key: "vet", label: "Vet", area: "health", table: "Vet visits and health" },
  { key: "vaccines", label: "Vaccines", area: "vaccines", table: "Vaccines and tests" },
  { key: "deworming", label: "Deworming", area: "vaccines", table: "Deworming and fecal counts" },
  { key: "farrier", label: "Farrier", area: "farrier", table: "Farrier visits" },
  { key: "dental", label: "Dental", area: "dental", table: "Dental work" },
  { key: "feed", label: "Feed", area: "feed", table: "Feed and supplements" },
  { key: "files", label: "Files", area: "documents", table: "Papers and files" },
];
export const isCareTab = (s: string | undefined): s is CareTab => CARE_TABS.some((t) => t.key === s);

export type CareKind = {
  key: string; label: string; area: AreaSlug; tab: CareTab | null;
  /** Suggested months until the next one is due (the member can change it on the form). */
  nextMonths?: number; nextWeeks?: number; nextDays?: number;
  /** Which extra boxes the add form shows. */
  fields?: CareField[];
};

export const CARE_KINDS: CareKind[] = [
  { key: "vet_visit", label: "Vet visit", area: "health", tab: "vet", fields: ["givenBy", "findings"] },
  { key: "illness", label: "Illness", area: "health", tab: "vet", fields: ["findings"] },
  { key: "injury", label: "Injury or lameness", area: "health", tab: "vet", fields: ["findings"] },
  { key: "medication", label: "Medication", area: "health", tab: "vet", fields: ["product", "dose", "until"] },
  { key: "therapy", label: "Therapy (chiro, massage, laser)", area: "health", tab: "vet", fields: ["givenBy", "findings"] },
  { key: "weight", label: "Weight or body score", area: "health", tab: "vet", fields: ["result"] },
  { key: "vitals", label: "Temperature, pulse, breathing", area: "health", tab: "vet", fields: ["result"] },
  { key: "xray", label: "X-ray or image", area: "health", tab: "vet", fields: ["givenBy", "findings"] },
  { key: "vaccine", label: "Vaccine", area: "vaccines", tab: "vaccines", nextMonths: 12, fields: ["product", "lot", "givenBy"] },
  { key: "coggins", label: "Coggins test", area: "travel", tab: "vaccines", nextMonths: 12, fields: ["givenBy", "result"] },
  { key: "health_certificate", label: "Health certificate (CVI)", area: "travel", tab: "vaccines", fields: ["givenBy"] },
  { key: "deworm", label: "Deworming", area: "vaccines", tab: "deworming", nextMonths: 6, fields: ["product", "dose"] },
  { key: "fecal_count", label: "Fecal egg count", area: "vaccines", tab: "deworming", nextMonths: 6, fields: ["result", "givenBy"] },
  { key: "trim", label: "Trim", area: "farrier", tab: "farrier", nextWeeks: 6, fields: ["givenBy", "findings"] },
  { key: "reset", label: "Reset", area: "farrier", tab: "farrier", nextWeeks: 6, fields: ["givenBy", "findings"] },
  { key: "new_shoes", label: "New shoes", area: "farrier", tab: "farrier", nextWeeks: 6, fields: ["givenBy", "findings"] },
  { key: "lost_shoe", label: "Lost shoe", area: "farrier", tab: "farrier", fields: ["findings"] },
  { key: "float", label: "Teeth floated", area: "dental", tab: "dental", nextMonths: 12, fields: ["givenBy", "findings"] },
  { key: "dental_exam", label: "Dental exam", area: "dental", tab: "dental", nextMonths: 12, fields: ["givenBy", "findings"] },
  { key: "feed_plan", label: "Feeding (what and how much)", area: "feed", tab: "feed", fields: ["product", "amount"] },
  { key: "supplement", label: "Supplement", area: "feed", tab: "feed", fields: ["product", "amount", "until"] },
  { key: "feed_change", label: "Feed change", area: "feed", tab: "feed", fields: ["product", "until"] },
  { key: "document", label: "Paper or file", area: "documents", tab: "files", fields: ["findings"] },
  { key: "note", label: "Note", area: "health", tab: null, fields: ["findings"] },
];

const BY_KEY = new Map(CARE_KINDS.map((k) => [k.key, k]));
export const kindOf = (key: string | null | undefined, kinds?: CareKind[]) => (key ? (kinds ? kinds.find((k) => k.key === key) : BY_KEY.get(key)) ?? null : null);
export const kindLabel = (key: string, kinds?: CareKind[]) => kindOf(key, kinds)?.label ?? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const kindsForTab = (tab: CareTab, kinds: CareKind[] = CARE_KINDS) => kinds.filter((k) => k.tab === tab);

/** Kinds that the add-record form on an area page offers. Areas without their own kinds log a general note. */
export function kindsForArea(area: AreaSlug, kinds: CareKind[] = CARE_KINDS): CareKind[] {
  const own = kinds.filter((k) => k.area === area && k.key !== "note");
  return own.length ? own : [{ key: "note", label: "Note", area, tab: null, fields: ["findings"] }];
}

/** A calendar item of this kind, once marked done, writes a care record of the same kind. */
export const writesRecord = (kind: string) => BY_KEY.has(kind) && kind !== "note";
