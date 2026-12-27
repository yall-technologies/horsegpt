// "Add several ads from a list": one ad on each line, as title, price, place.
export type AdRow = { title: string; price: string; city: string; state: string };

const PRICE = /^\$?\s?\d+(\.\d{1,2})?$/;
const SHORT = /^\$?\s?\d{1,3}$/;
const THOUSANDS = /^\d{3}(\.\d{1,2})?$/;

function cells(line: string): string[] {
  const parts = line.split(/[\t;|]/.test(line) ? /[\t;|]/ : ",").map((p) => p.trim());
  // "1,200" typed in a comma list comes apart: put the price back together.
  while (parts.length > 2 && SHORT.test(parts[1] ?? "") && THOUSANDS.test(parts[2] ?? "")) parts.splice(1, 2, `${parts[1]}${parts[2]}`);
  return parts;
}

/** The rows of a pasted list, or the first line that cannot be read. */
export function readAdRows(pasted: string, states: ReadonlySet<string>): { rows: AdRow[]; bad: string | null } {
  const rows: AdRow[] = [];
  for (const line of pasted.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [title = "", price = "", ...rest] = cells(line);
    const typed = price.replace(/,/g, "");
    const place = rest.join(" ").trim().split(/\s+/).filter(Boolean);
    const last = (place[place.length - 1] ?? "").toUpperCase();
    const state = states.has(last) ? last : "";
    if (title.length <= 2 || (typed && !PRICE.test(typed))) return { rows: [], bad: line };
    rows.push({ title, price: typed.replace(/[$\s]/g, ""), city: (state ? place.slice(0, -1) : place).join(" "), state });
  }
  return { rows, bad: null };
}
