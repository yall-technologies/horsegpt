import { plain } from "./words-in.ts";

const ROW = /^\s*\|(.+)\|\s*$/;
const LEAST_COLUMNS = 3; // parents, grandparents and one more: a table with fewer may be about anything
const PARENTS = ["sire", "dam"];

/** The parents a pedigree table gives, said in words: "sample echo sire sample high grove". In such a table the horse itself
 *  stands in the page's title, and the first column holds its sire, then its dam. */
export function parentsInTables(pages: readonly { title?: string; text?: string }[]): string[] {
  return pages.flatMap(({ title = "", text = "" }) => {
    const first: string[] = [];
    for (const line of text.split("\n")) {
      const cells = ROW.exec(line)?.[1]?.split("|").map((cell) => cell.trim()) ?? [];
      if (cells.length >= LEAST_COLUMNS && /\p{L}/u.test(cells[0]!)) first.push(cells[0]!);
    }
    if (first.length !== PARENTS.length) return []; // more names there, or fewer, is another kind of table
    return first.map((name, i) => `${plain(title).join(" ")} ${PARENTS[i]} ${plain(name).join(" ")}`);
  });
}

/** Every page inside what a lookup gave back, however deep. */
export function pagesIn(output: unknown): { title?: string; text?: string }[] {
  if (Array.isArray(output)) return output.flatMap(pagesIn);
  if (!output || typeof output !== "object") return [];
  const o = output as Record<string, unknown>;
  return typeof o.text === "string" && typeof o.title === "string" ? [{ title: o.title, text: o.text }] : Object.values(o).flatMap(pagesIn);
}
