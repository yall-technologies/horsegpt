// Pasted lines of "back number, link" or "back number, link, price". Lines that don't fit are handed back, never dropped.
export const CLIP_TEXT_MAX = 500_000;
const BACK_MAX = 10;
const URL_MAX = 500;
const LINK = /^https:\/\/[^\s]+$/;
const PRICE = /^\$?(\d+(\.\d{1,2})?)$/;

export type ClipLine = { back: string; url: string; price_cents: number | null };

export function parseClipLines(input: string): { rows: ClipLine[]; bad: string[] } {
  const rows: ClipLine[] = [], bad: string[] = [];
  for (const line of input.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [first = "", url = "", price = "", ...rest] = line.split(/[,\t;]/).map((p) => p.trim());
    const back = first.replace(/^#/, "");
    const dollars = PRICE.exec(price)?.[1];
    if (!back || back.length > BACK_MAX || url.length > URL_MAX || !LINK.test(url) || (price && !dollars) || rest.some(Boolean)) bad.push(line.trim());
    else rows.push({ back, url, price_cents: dollars ? Math.round(Number(dollars) * 100) : null });
  }
  return { rows, bad };
}
