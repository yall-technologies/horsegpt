import "server-only";

/** Letters and signs only, in one spelling, so the two ways of asking pdf.js for a page's words can be compared. */
const bare = (s: string) => s.normalize("NFKC").replace(/[\s\p{C}\p{M}]+/gu, "");

function holds(text: string, pieces: string): boolean {
  const left = new Map<string, number>();
  for (const c of text) left.set(c, (left.get(c) ?? 0) + 1);
  for (const c of pieces) {
    const n = left.get(c) ?? 0;
    if (!n) return false;
    left.set(c, n - 1);
  }
  return true;
}

/** pdf.js leaves words past the page's edge out of the page's text. The file holds them, so they go below it. */
export function withLeftOut(text: string, printed: readonly string[]): string {
  const page = bare(text);
  if (holds(page, bare(printed.join("")))) return text;
  let at = 0;
  const leftOut = printed.filter((p) => {
    const words = bare(p);
    if (!page.startsWith(words, at)) return true;
    at += words.length;
    return false;
  });
  return `${text}\n${(at === page.length ? leftOut : printed).join(" ")}`;
}
