// Reads RSS 2.0 and Atom feeds into headlines: title, link, date (and a podcast episode's page).
// Never keeps article text. No XML library: feeds are small and we only need a few tags.

export type FeedItem = { id: string; title: string; link: string; published: string | null; audio: boolean };
export type ParsedFeed = { title: string | null; site: string | null; items: FeedItem[] };

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** Tag text: CDATA kept as is, other text decoded, any inner markup removed, spaces squeezed. */
export function textOf(inner: string): string {
  const parts: string[] = [];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner))) {
    parts.push(decodeEntities(inner.slice(last, m.index)));
    parts.push(m[1]);
    last = m.index + m[0].length;
  }
  parts.push(decodeEntities(inner.slice(last)));
  return parts.join("").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? textOf(m[1]) : null;
}
function attr(tagText: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tagText);
  return m ? decodeEntities(m[2] ?? m[3] ?? "") : null;
}

/** Only http(s) links are kept (no javascript: or data: links from a feed). */
export function safeLink(href: string | null, base?: string | null): string | null {
  if (!href) return null;
  try {
    const u = new URL(href.trim(), base ?? undefined);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch { return null; }
}

export function toIsoDate(s: string | null): string | null {
  if (!s) return null;
  const t = Date.parse(s.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function parseFeed(xml: string, max = 30): ParsedFeed {
  const body = xml.slice(0, 2_000_000);
  const isAtom = /<feed[\s>]/i.test(body) && !/<rss[\s>]/i.test(body);
  const items: FeedItem[] = [];
  if (isAtom) {
    const head = body.split(/<entry[\s>]/i)[0];
    const siteTag = /<link\b[^>]*rel\s*=\s*["']alternate["'][^>]*>/i.exec(head)?.[0] ?? /<link\b(?![^>]*rel\s*=\s*["']self)[^>]*>/i.exec(head)?.[0] ?? null;
    const site = siteTag ? safeLink(attr(siteTag, "href")) : null;
    for (const m of body.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)) {
      const e = m[1];
      const links = [...e.matchAll(/<link\b[^>]*>/gi)].map((x) => x[0]);
      const alt = links.find((l) => !/rel\s*=/.test(l) || /rel\s*=\s*["']alternate["']/i.test(l)) ?? null;
      const enclosure = links.some((l) => /rel\s*=\s*["']enclosure["']/i.test(l) && /type\s*=\s*["']audio\//i.test(l));
      const link = safeLink(alt ? attr(alt, "href") : null, site);
      const title = tag(e, "title");
      if (!link || !title) continue;
      items.push({ id: tag(e, "id") ?? link, title: title.slice(0, 300), link, published: toIsoDate(tag(e, "published") ?? tag(e, "updated")), audio: enclosure });
    }
    return { title: tag(head, "title"), site, items: sortNewest(items).slice(0, max) };
  }
  const channel = body.split(/<item[\s>]/i)[0];
  const site = safeLink(tag(channel, "link"));
  for (const m of body.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const e = m[1];
    const enc = /<enclosure\b[^>]*>/i.exec(e)?.[0] ?? null;
    const audio = Boolean(enc && /type\s*=\s*["']audio\//i.test(enc));
    const guid = tag(e, "guid");
    const link = safeLink(tag(e, "link"), site) ?? (guid && /^https?:/i.test(guid) ? safeLink(guid) : null);
    const title = tag(e, "title");
    if (!link || !title) continue;
    items.push({ id: guid || link, title: title.slice(0, 300), link, published: toIsoDate(tag(e, "pubDate") ?? tag(e, "dc:date")), audio });
  }
  return { title: tag(channel, "title"), site, items: sortNewest(items).slice(0, max) };
}

function sortNewest(items: FeedItem[]): FeedItem[] {
  return [...items].sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
}

/** Feeds an admin adds must be public web addresses: no local or private network hosts (unless tests allow it). */
export function feedUrlProblem(input: string, allowLocal = false): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return "That isn't a web address. It should start with https://"; }
  if (u.protocol !== "https:" && !(allowLocal && u.protocol === "http:")) return "Use an https:// address.";
  if (u.username || u.password) return "Leave out any user name or password.";
  if (u.port && !allowLocal) return "Use a normal web address without a port number.";
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const local = h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")
    || /^(127|10|0)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    || h === "::1" || /^f[cd]/.test(h) || /^fe80/.test(h) || !h.includes(".") && !h.includes(":");
  if (local && !allowLocal) return "That address is on a private network. Use the site's public feed address.";
  return null;
}
