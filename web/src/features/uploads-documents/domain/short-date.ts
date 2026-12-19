import { MONTHS } from "./extract-core-shared";

export function shortDate(iso: string | null): string {
  if (!iso) return "Date unknown";
  const [y, mo, d] = iso.split("-").map(Number);
  return `${MONTHS[mo - 1].slice(0, 3)} ${d}, ${y}`;
}
