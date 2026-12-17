export const REPORT_REASONS = [
  ["spam", "Spam or a scam"],
  ["fake", "Fake, or pretending to be someone else"],
  ["harassment", "Bullying or harassment"],
  ["animal_welfare", "Animal welfare worry"],
  ["minor", "Shows a child's name or details"],
  ["inappropriate", "Rude or inappropriate"],
  ["other", "Something else"],
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number][0];
export const REASON_LABEL: Record<string, string> = Object.fromEntries(REPORT_REASONS);
export type ReportKind = "profile" | "animal" | "member";

// Only same-site paths, so a form can't send someone elsewhere.
export function safeBack(path: unknown, fallback = "/profiles") {
  const s = String(path ?? "");
  return /^\/(?!\/)[A-Za-z0-9/_.-]*$/.test(s) ? s : fallback;
}
