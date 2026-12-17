// Job post kinds, in plain words.
export const JOB_KINDS: [string, string][] = [
  ["full_time", "Full time"],
  ["part_time", "Part time"],
  ["seasonal", "Seasonal or show season"],
  ["working_student", "Working student"],
  ["day_work", "Day work"],
  ["contract", "Contract"],
];
export const JOB_KIND_LABEL: Record<string, string> = Object.fromEntries(JOB_KINDS);
export const isJobKind = (k: unknown): k is string => typeof k === "string" && k in JOB_KIND_LABEL;
// The same rule the database uses: no phone numbers or emails in a post (people answer by HorseGPT message).
export const CONTACT_IN_TEXT = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/i;
