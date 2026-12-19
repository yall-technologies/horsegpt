import { MONTHS } from "./extract-core-shared";

export function longDate(iso: string | null): string {
  if (!iso) return "UNKNOWN";
  const [y, mo, d] = iso.split("-").map(Number);
  return `${MONTHS[mo - 1]} ${d}, ${y}`;
}
