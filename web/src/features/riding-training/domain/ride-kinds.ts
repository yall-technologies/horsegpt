// Kinds of session and the words for how it went.

export const LOG_KINDS = [
  ["ride", "Ride"], ["workout", "Workout"], ["lesson", "Lesson"], ["trail", "Trail ride"],
  ["pattern", "Pattern work"], ["rest", "Rest day"], ["fitness", "Rider fitness"],
] as const;
export type LogKind = (typeof LOG_KINDS)[number][0] | "run";
export const KIND_LABEL: Record<string, string> = { ...Object.fromEntries(LOG_KINDS), run: "Timed run" };
export const isLogKind = (k: string): k is LogKind => k in KIND_LABEL;

export const HOW_LABEL: Record<number, string> = { 1: "Rough", 2: "Not great", 3: "OK", 4: "Good", 5: "Great" };
