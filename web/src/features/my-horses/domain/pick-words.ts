// Horse picker (S02) helpers: search match across registered and barn names, A to Z letters, and the read-back line.
// No imports (unit tested).
export type PickRow = { id: string; name: string; barnName: string | null; details: string };

export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
export const letterOf = (s: string) => { const c = s.trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };

export function matches(r: PickRow, q: string): boolean {
  const f = fold(q);
  return !f || fold(r.name).includes(f) || fold(r.barnName ?? "").includes(f);
}

export const callName = (r: PickRow) => r.barnName || r.name;

export function readBack(picked: PickRow[]): string {
  if (picked.length === 0) return "No horses picked.";
  const names = picked.map(callName);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Picked ${picked.length} horse${picked.length === 1 ? "" : "s"}: ${list}.`;
}
