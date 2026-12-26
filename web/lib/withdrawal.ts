// "Days until clear" for competition. Only drugs with a published USEF detection time are here. Everything else says
// "ask your vet". These are not rules and not a defense: USEF says so itself, and every horse is different.
import { addDays, daysBetween } from "./care-dates.ts";

export const USEF_SOURCE = {
  id: "usef-guidelines", label: "USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable", url: "https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines",
  supports: "detection times in days or hours for the drugs listed below (USEF-rule competition in the United States only; FEI may differ)", checked: "checked 2026-12-16 (first 100,000 characters of the page read)",
};
export const WITHDRAWAL_SOURCES = [USEF_SOURCE];
export const WITHDRAWAL_WARNING = "USEF says these times are not part of the rules, assume a normal therapeutic dose, and will not protect you after a positive test. Other shows (FEI, breed groups, rodeo, racing) can have different rules. Ask your vet and read your show's rule book.";
export const ASK_YOUR_VET = "No published time found for this drug. Ask your vet and the show's rule book before you compete.";

export type Withdrawal = { key: string; label: string; days: number; match: string[]; note?: string };

// days = USEF detection time (hours rounded up to whole days).
export const WITHDRAWALS: Withdrawal[] = [
  { key: "phenylbutazone", label: "Phenylbutazone (bute)", days: 3, match: ["phenylbutazone", "bute", "butazolidin", "pributazone"] },
  { key: "flunixin", label: "Flunixin (Banamine)", days: 3, match: ["flunixin", "banamine", "prevail"] },
  { key: "acepromazine", label: "Acepromazine", days: 7, match: ["acepromazine", "ace"] },
  { key: "xylazine", label: "Xylazine", days: 7, match: ["xylazine", "rompun", "anased"] },
  { key: "detomidine", label: "Detomidine (Dormosedan)", days: 2, match: ["detomidine", "dormosedan"], note: "48 hours, depends on dose" },
  { key: "gabapentin", label: "Gabapentin", days: 14, match: ["gabapentin"] },
  { key: "lidocaine", label: "Lidocaine, mepivacaine and similar numbing drugs", days: 7, match: ["lidocaine", "mepivacaine", "carbocaine", "bupivacaine"] },
  { key: "procaine", label: "Procaine and procaine penicillin", days: 14, match: ["procaine"] },
  { key: "methylpred", label: "Methylprednisolone (Depo-Medrol)", days: 14, match: ["methylprednisolone", "depo-medrol", "depomedrol", "depo medrol"] },
  { key: "triamcinolone", label: "Triamcinolone and betamethasone", days: 7, match: ["triamcinolone", "vetalog", "kenalog", "betamethasone", "betavet"] },
  { key: "bisphosphonate", label: "Osphos and Tildren (clodronate, tiludronate)", days: 28, match: ["osphos", "tildren", "clodronate", "tiludronate"] },
  { key: "antihistamine", label: "Antihistamines (cyproheptadine, pyrilamine)", days: 7, match: ["cyproheptadine", "pyrilamine"] },
  { key: "hydroxyzine", label: "Hydroxyzine and cetirizine", days: 10, match: ["hydroxyzine", "cetirizine", "atarax", "zyrtec"] },
  { key: "albuterol", label: "Albuterol (breathing drugs)", days: 7, match: ["albuterol"] },
  { key: "depo-provera", label: "Medroxyprogesterone (Depo-Provera)", days: 90, match: ["medroxyprogesterone", "depo-provera", "depo provera"] },
];

/** Does this text name one of these drugs? Whole words only, so "bute" does not match "distribute". */
export function namesDrug(text: string | null | undefined, names: string[]): boolean {
  const s = (text ?? "").toLowerCase().trim();
  return s !== "" && names.some((m) => new RegExp(`(^|[^a-z])${esc(m)}($|[^a-z])`).test(s));
}
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function findWithdrawal(drugName: string | null | undefined, list: Withdrawal[] = WITHDRAWALS): Withdrawal | null {
  return list.find((w) => namesDrug(drugName, w.match)) ?? null;
}
export const withdrawalByKey = (k: string | null | undefined) => WITHDRAWALS.find((w) => w.key === k) ?? null;

export type Clearance =
  | { known: false; message: string }
  | { known: true; label: string; days: number; clearOn: string; daysLeft: number; clear: boolean; message: string };

/** Last day given -> the first day the USEF detection time has passed, and days left from today. */
export function clearance(drugName: string, lastGivenYmd: string | null, today: string, list: Withdrawal[] = WITHDRAWALS): Clearance {
  const w = findWithdrawal(drugName, list);
  if (!w) return { known: false, message: ASK_YOUR_VET };
  if (!lastGivenYmd) return { known: false, message: `${w.label}: the list says ${w.days} day${w.days === 1 ? "" : "s"}. Give a dose first to see the date.` };
  const clearOn = addDays(lastGivenYmd, w.days);
  const daysLeft = Math.max(0, daysBetween(today, clearOn));
  const clear = daysLeft === 0;
  return { known: true, label: w.label, days: w.days, clearOn, daysLeft, clear,
    message: clear ? `${w.label}: ${w.days} days have passed since the last dose.` : `${w.label}: ${daysLeft} more day${daysLeft === 1 ? "" : "s"} (clear on ${clearOn}).` };
}
