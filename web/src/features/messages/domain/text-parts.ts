export type TextPart = { text: string; href?: string };
const LINK = /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/gi;

/** Splits a message into plain words and web links, so links can be tapped and nothing is ever treated as code. */
export function textParts(body: string): TextPart[] {
  const out: TextPart[] = [];
  let at = 0;
  for (const hit of body.matchAll(LINK)) {
    if (hit.index > at) out.push({ text: body.slice(at, hit.index) });
    out.push({ text: hit[0], href: hit[0] });
    at = hit.index + hit[0].length;
  }
  if (at < body.length) out.push({ text: body.slice(at) });
  return out;
}

/** The people named with @ in what is typed so far. A longer name wins over a shorter one that starts the same. */
export function namedIn(body: string, people: readonly { user_id: string; name: string }[]): string[] {
  let left = body.toLowerCase();
  return [...people].sort((a, b) => b.name.length - a.name.length).flatMap((p) => {
    const tag = `@${p.name.toLowerCase()}`;
    if (!left.includes(tag)) return [];
    left = left.replaceAll(tag, " ");
    return [p.user_id];
  });
}
/** The @ word being typed right before the cursor, if any. */
export const openTag = (before: string): string | null => /(?:^|\s)@([\p{L}\d .'-]{0,30})$/u.exec(before)?.[1] ?? null;
