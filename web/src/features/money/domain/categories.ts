export type Category = { id: string; key: string; label: string; kind: "income" | "expense"; baseKind: string; taxLine: string | null; mine: boolean; active: boolean };

export type TaxLine = { line: string; name: string };
/** "16 Feed; 24b Rent or lease: other" -> lines. Admin keeps the list; a part without a line number is left out. */
export function parseTaxLines(text: string): TaxLine[] {
  return text.split(";").map((p) => /^\s*(\d{1,2}[a-g]?)\s+(.+?)\s*$/.exec(p)).filter((m): m is RegExpExecArray => m !== null).map((m) => ({ line: m[1] ?? "", name: m[2] ?? "" }));
}
const HALF = 0.5;
/** 24b sorts after 24 and before 25. */
export const lineOrder = (line: string) => parseFloat(line) + (/[a-g]$/.test(line) ? HALF : 0);
