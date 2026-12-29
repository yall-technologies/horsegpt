export type BookPart = { seq: number; heading: string | null; body: string };

const HEADING_MAX = 300, TITLE_MAX = 90, SHORT_LINE = 60, REPEATED = 6, HEADING_DEPTH = 2;
const NUMBERED = /^((?:[A-Z]{1,3}\s?)?\d+(?:\.\d+)+)\.?\s+(.*)$/;
const LEADERS = /\.{4,}\s*[\dA-Za-z-]*\s*$/;
const SECTION = /^(?:rule|section|article|chapter|part)\s+(?:\d+|[ivxlc]+|[a-z])[.:)]?(?:\s+[A-Z].*)?$/i;

/** The same line on many pages (a page header or footer), with its page number taken off. */
const bare = (line: string) => line.replace(/\d+/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const isTitle = (line: string) => line.length <= TITLE_MAX && /^[A-Za-z]/.test(line) && !/[.;,]$/.test(line) && (SECTION.test(line) || (line === line.toUpperCase() && /[A-Z]{3}/.test(line)));
const outer = (no: string) => no.split(".").slice(0, HEADING_DEPTH).join(".");

/** The last sentence end before `max`, never the full stop of a bare number or letter ("8." or "b."), which opens the next rule. */
function sentenceEnd(text: string, max: number): number {
  let at = text.lastIndexOf(". ", max - 1);
  while (at > 0 && /(?:^|[\s(])(?:\d+|[A-Za-z])$/.test(text.slice(0, at))) at = text.lastIndexOf(". ", at - 1);
  return at;
}

/** Cuts text at sentence ends, or at spaces, so no part is longer than `max`. */
function cut(text: string, max: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const stop = sentenceEnd(rest, max), space = rest.lastIndexOf(" ", max);
    const at = stop > max / 2 ? stop + 1 : space > max / 2 ? space : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...out, rest] : out;
}

/** Splits a rulebook's text into parts the AI can quote: whole rules stay together, under the name of their section. */
export function splitBook(text: string, max: number): BookPart[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/([a-z]) ?- ?\n(?=[a-z])/g, "$1").split("\n").map((l) => l.replace(/\*{2}/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const seen = new Map<string, number>();
  for (const l of lines) if (l.length <= SHORT_LINE && !NUMBERED.test(l)) seen.set(bare(l), (seen.get(bare(l)) ?? 0) + 1);
  const rules: { head: string | null; text: string }[] = [];
  let title: string | null = null, head: string | null = null;
  const kept = lines.filter((l) => !LEADERS.test(l) && /[A-Za-z]/.test(l) && (l.length > SHORT_LINE || NUMBERED.test(l) || (seen.get(bare(l)) ?? 0) < REPEATED));
  // The contents page names the sections the text itself doesn't, unless two chapters share a number.
  const contents = new Map<string, string | null>();
  for (const l of lines) {
    const [, no, name] = (LEADERS.test(l) && NUMBERED.exec(l.replace(LEADERS, ""))) || [];
    if (no && name) contents.set(no, contents.has(no) && contents.get(no) !== name.trim() ? null : name.trim());
  }
  // A rule number with only a name behind it, and its own rules right after it, names those rules.
  const names = new Map<string, string>();
  for (const [i, l] of kept.entries()) {
    const [, no, name] = NUMBERED.exec(l) ?? [];
    if (no && name !== undefined) {
      // A long name runs on to a second line.
      const more = kept[i + 1]?.startsWith(`${no}.`) ? "" : kept[i + 2]?.startsWith(`${no}.`) ? ` ${kept[i + 1]}` : null;
      if (no === outer(no) && more !== null) names.set(no, name + more);
      const section = names.get(outer(no)) ?? contents.get(outer(no));
      head = section ? `${outer(no)} ${section}` : title;
      rules.push({ head, text: l });
    } else if (isTitle(l)) {
      title = head = l;
    } else if (rules.at(-1) && rules.at(-1)!.head === head) rules.at(-1)!.text += ` ${l}`;
    else rules.push({ head, text: l });
  }
  const parts: Omit<BookPart, "seq">[] = [];
  for (const r of rules) {
    for (const body of cut(r.text, max)) {
      const last = parts.at(-1);
      if (last && last.heading === (r.head?.slice(0, HEADING_MAX) ?? null) && last.body.length + body.length < max) last.body += `\n${body}`;
      else parts.push({ heading: r.head?.slice(0, HEADING_MAX) ?? null, body });
    }
  }
  return parts.map((p, seq) => ({ seq, ...p }));
}
