// Admin Studio, automatic checks (W51): the numbers each rule uses, written as plain lines an admin can edit,
// e.g. "barrel = 12.5" for the fastest believable barrel time. Stored in the rule's extra (results_lists).
export type Floor = { match: string; seconds: number };
const NUMBER_KEYS = ["record_margin_seconds", "record_min_runs", "split_seconds"] as const;

export function floorsText(floors: unknown): string {
  return Array.isArray(floors) ? floors.map((f: Floor) => `${f.match} = ${f.seconds}`).join("\n") : "";
}

export function parseFloors(text: string): Floor[] {
  return text.split("\n").map((l) => /^\s*([a-z][a-z ]{0,38}[a-z])\s*=\s*(\d{1,3}(?:\.\d{1,3})?)\s*$/i.exec(l))
    .filter((m): m is RegExpExecArray => !!m).map((m) => ({ match: m[1]!.toLowerCase().trim(), seconds: Number(m[2]) }));
}

// The rule's new extra from the form: floors when the rule has them, and each number field that was filled in.
export function checkExtra(f: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (f.has("floors")) out.floors = parseFloors(String(f.get("floors") ?? ""));
  for (const k of NUMBER_KEYS) {
    const v = String(f.get(k) ?? "").trim();
    if (v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0) out[k] = Number(v);
  }
  return out;
}
export const CHECK_NUMBERS: Record<string, { key: (typeof NUMBER_KEYS)[number]; label: string }[]> = {
  impossible_time: [{ key: "record_margin_seconds", label: "Seconds under the fastest verified run" }, { key: "record_min_runs", label: "Verified runs needed first" }],
  wrong_division: [{ key: "split_seconds", label: "Seconds per division" }],
};
