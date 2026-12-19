import { MONTHS } from "./extract-core-shared.ts";

export function longDate(iso: string | null): string {
  if (!iso) return "UNKNOWN";
  const [y, mo = 0, d] = iso.split("-").map(Number);
  const month = MONTHS[mo - 1] ?? "UNKNOWN";
  return `${month} ${d}, ${y}`;
}
