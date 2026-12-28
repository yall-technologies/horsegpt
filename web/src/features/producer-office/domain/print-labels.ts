// Paper and label sizes for the print pages, and how many back numbers go on each sheet.
const QUARTERS = 4;
const LETTER_FITS: readonly number[] = [1, 2, QUARTERS];
export const PAPER = {
  letter: { name: "Letter paper", page: "letter", margin: "0.4in", per: LETTER_FITS },
  label4x6: { name: "4 by 6 label", page: "4in 6in", margin: "0.15in", per: [1] },
  labelSmall: { name: "Small label", page: "2.25in 1.25in", margin: "0.05in", per: [1] },
} as const;
export type PaperKey = keyof typeof PAPER;

export const paperKey = (v: string | undefined): PaperKey => (v && Object.hasOwn(PAPER, v) ? (v as PaperKey) : "letter");

/** The asked number per sheet when that paper allows it, else one. */
export function perSheet(paper: PaperKey, asked: string | undefined): number {
  const allowed: readonly number[] = PAPER[paper].per;
  return allowed.includes(Number(asked)) ? Number(asked) : 1;
}

export function pages<T>(items: T[], size: number): T[][] {
  const step = Math.max(1, Math.floor(size));
  return Array.from({ length: Math.ceil(items.length / step) }, (_, i) => items.slice(i * step, (i + 1) * step));
}

export const pageCss = (paper: PaperKey) => `@page { size: ${PAPER[paper].page}; margin: ${PAPER[paper].margin}; }`;

/** One back number for each rider number still in the show, in number order. */
export function backNumbers(entries: { back_number: string | null; rider_name: string | null; status: string }[]): { number: string; rider: string }[] {
  const by = new Map<string, string>();
  for (const e of entries) {
    if (!e.back_number || e.status === "scratched" || e.status === "cancelled") continue;
    if (!by.get(e.back_number)) by.set(e.back_number, e.rider_name ?? "");
  }
  return [...by].map(([number, rider]) => ({ number, rider })).sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true }));
}

// Bold width of one character against its height, with a little to spare: digits, and anything wider (letters, dashes).
const WIDE = { digit: 0.66, other: 1 };
const WHOLE_BOX = 100;

/** The number at its full size, or as big as its own box lets the whole number show: on a phone, on a label, or when it is a long one. */
export function backNumberSize(px: number, number: string): string {
  const ems = [...number].reduce((sum, c) => sum + (/\d/.test(c) ? WIDE.digit : WIDE.other), 0);
  return `min(${px}px, ${(WHOLE_BOX / Math.max(1, ems)).toFixed(2)}cqw)`;
}
