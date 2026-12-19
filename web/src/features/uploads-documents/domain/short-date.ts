import { MONTHS } from "./extract-core-shared.ts";

export function shortDate(iso: string | null): string {
  if (!iso) return "Date unknown";
  const [y, mo = 0, d] = iso.split("-").map(Number);
  const month = MONTHS[mo - 1] ?? "UNKNOWN";
  return `${month.slice(0, 3)} ${d}, ${y}`;
}
