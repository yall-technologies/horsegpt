// "Days until clear" for competition. Only drugs with a published USEF detection time are here. Everything else says
// "ask your vet". These are not rules and not a defense: USEF says so itself, and every horse is different.
import { addDays, daysBetween, longDate } from "./care-dates.ts";

export const USEF_SOURCE = {
  id: "usef-guidelines", label: "USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable", url: "https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines",
  supports: "detection times in days or hours for the drugs listed below (USEF-rule competition in the United States only; FEI may differ)", checked: "checked 2026-12-04",
};
// USEF press release of July 27, 2026 (usef.org/media/press-releases/us-equestrian-releases-new-guidance-for), read 2026-12-27: cetirizine is permitted in competition, effective immediately. It names no dose or hours,
// and says hydroxyzine stays prohibited and that other bodies still prohibit cetirizine. The booklet's older table under the update still has both at 10 days.
// The same booklet puts endurance and FEI disciplines under GR409, which goes by FEI's list, and FEI's list (2025, inside.fei.org) has cetirizine as a controlled medication.
export const USEF_CETIRIZINE = {
  id: "usef-cetirizine", label: "USEF Equine Drugs and Medications, important update effective July 27, 2026 (cetirizine)", url: "https://www.usef.org/forms-pubs/2Zp2C_YKs4s/2026-equine-drugs-medications",
  supports: "cetirizine allowed in USEF competition since July 27, 2026, except where FEI's list applies (FEI disciplines, endurance); hydroxyzine still prohibited", checked: "checked 2026-12-27",
};
export const WITHDRAWAL_SOURCES = [USEF_SOURCE, USEF_CETIRIZINE];
export const WITHDRAWAL_WARNING = "USEF says these times are not part of the rules, assume a normal therapeutic dose, and will not protect you after a positive test. Other shows (FEI, breed groups, rodeo, racing) can have different rules. Ask your vet and read your show's rule book.";
export const ASK_YOUR_VET = "No published time found for this drug. Ask your vet and the show's rule book before you compete.";

export type Withdrawal = { key: string; label: string; days: number; match: string[]; note?: string };

// days = USEF detection time (hours rounded up to whole days). 0 = USEF allows it with no wait, and the note says since when.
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
  { key: "hydroxyzine", label: "Hydroxyzine", days: 10, match: ["hydroxyzine", "atarax"] },
  { key: "cetirizine", label: "Cetirizine (Zyrtec)", days: 0, match: ["cetirizine", "zyrtec"], note: "USEF has allowed it in competition since July 27, 2026, on a vet's order. FEI events and endurance go by FEI's list, where it is still controlled." },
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
  // A mix can name more than one medicine on the list: the longest wait counts.
  const found = list.filter((w) => namesDrug(drugName, w.match)).reduce<Withdrawal | null>((most, w) => (most && most.days >= w.days ? most : w), null);
  return found?.days === 0 && !onlyThis(drugName ?? "", found.match) ? null : found;
}
// "No wait" is only said for the medicine by itself. Zyrtec-D, or a mix with something else, holds a second drug the list doesn't clear.
const PLAIN = /\b(hcl|hydrochloride|dihydrochloride|tablets?|tabs?|pills?|capsules?|syrup|liquid|powder|oral|generic|mg|ml|g)\b/g;
function onlyThis(drug: string, names: string[]): boolean {
  const rest = names.reduce((s, m) => s.replaceAll(m, " "), drug.toLowerCase()).replace(/\d+/g, " ").replace(PLAIN, " ");
  return !/[a-z]/.test(rest);
}
/** Are these two names the same medicine? "Bute" on a plan and "Phenylbutazone paste" in the log are. */
export function sameMedicine(a: string, b: string, list: Withdrawal[] = WITHDRAWALS): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return a.trim() !== "";
  return list.some((w) => namesDrug(a, w.match) && namesDrug(b, w.match));
}
export const withdrawalByKey = (k: string | null | undefined) => WITHDRAWALS.find((w) => w.key === k) ?? null;

export type Clearance =
  | { known: false; message: string }
  | { known: true; label: string; days: number; clearOn: string; daysLeft: number; clear: boolean; message: string };

const noWait = (w: Withdrawal) => `${w.label}: ${w.note ?? "the list has no wait for it."}`;

/** Last day given -> the first whole day after the USEF detection time has passed, and days left from today. The wait runs from the hour of the dose, so the day it runs out isn't clear yet. */
export function clearance(drugName: string, lastGivenYmd: string | null, today: string, list: Withdrawal[] = WITHDRAWALS): Clearance {
  const w = findWithdrawal(drugName, list);
  if (!w) return { known: false, message: ASK_YOUR_VET };
  if (w.days === 0 && !lastGivenYmd) return { known: false, message: noWait(w) };
  if (!lastGivenYmd) return { known: false, message: `${w.label}: the list says ${w.days} day${w.days === 1 ? "" : "s"}. Give a dose first to see the date.` };
  const clearOn = addDays(lastGivenYmd, w.days === 0 ? 0 : w.days + 1);
  const daysLeft = Math.max(0, daysBetween(today, clearOn));
  const clear = daysLeft === 0;
  return { known: true, label: w.label, days: w.days, clearOn, daysLeft, clear,
    message: w.days === 0 ? noWait(w) : clear ? `${w.label}: ${w.days} days have passed since the last dose.` : `${w.label}: ${daysLeft} more day${daysLeft === 1 ? "" : "s"} (clear on ${longDate(clearOn)}).` };
}
