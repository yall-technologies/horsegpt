// HorseGPT DNA registry (S18) words: the steps, which parent the lab excluded, and the kit price. No imports.
export const DNA_STEPS = [["ordered", "Kit ordered"], ["kit_sent", "Kit in the mail to you"], ["sample_received", "Hair sample at the lab"],
  ["result", "Lab result in"], ["papers_issued", "HorseGPT papers issued"]] as const;
const EXTRA: Record<string, string> = { not_matched: "Parentage didn't match", cancelled: "Cancelled" };
const LABS: Record<string, string> = { uc_davis_vgl: "UC Davis Veterinary Genetics Laboratory", etalon: "Etalon" };

export const stepWord = (s: string) => DNA_STEPS.find(([k]) => k === s)?.[1] ?? EXTRA[s] ?? s;
export const labWord = (l: string) => LABS[l] ?? l;
export const stepIndex = (s: string) => DNA_STEPS.findIndex(([k]) => k === s);

const CENTS = 100;
export const priceWords = (cents: number) => `$${(cents / CENTS).toFixed(2)}`;

export function excludedWords(sireOk: boolean | null, damOk: boolean | null): string | null {
  if (sireOk === false && damOk === false) return "The lab excluded both the sire and the dam on file.";
  if (sireOk === false) return "The lab excluded the sire on file.";
  if (damOk === false) return "The lab excluded the dam on file.";
  return null;
}
