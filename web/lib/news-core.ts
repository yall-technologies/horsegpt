// Horse news and podcasts: a small hand-written RSS 2.0 / RSS 1.0 / Atom reader (no npm package) and the plain
// rules for what we keep. We keep only a headline, a link out, a date, a short plain-text summary (300 letters at
// most) and a podcast's audio link. Never the full article.
// Pure functions only, so they can be unit tested (tests/unit/news-core.test.mjs).

export const SUMMARY_MAX = 300;
export const TITLE_MAX = 300;
export const MAX_ITEMS = 50;
export const FEED_TIMEOUT_MS = 5000;
export const FEED_MAX_BYTES = 2_000_000;
export const REFRESH_MINUTES = 30;

export type FeedItem = {
  guid: string;
  title: string;
  link: string;
  published_at: string | null;
  summary: string | null;
  audio_url: string | null;
  audio_type: string | null;
};
export type ParsedFeed = { format: "rss" | "atom" | "rdf"; title: string | null; items: FeedItem[] };

export const NEWS_TOPICS: [string, string][] = [
  ["general", "General"],
  ["health", "Horse health"],
  ["training", "Training"],
  ["barrel_racing", "Barrel racing"],
  ["reining", "Reining"],
  ["cutting", "Cutting"],
  ["roping", "Roping"],
  ["rodeo", "Rodeo"],
  ["dressage", "Dressage"],
  ["eventing", "Eventing"],
  ["hunter_jumper", "Hunters and jumpers"],
  ["racing", "Racing"],
  ["breeding", "Breeding"],
  ["western", "Western"],
  ["english", "English"],
  ["trail", "Trail"],
  ["youth", "Youth riders"],
  ["business", "Horse business"],
];
export const TOPIC_LABEL: Record<string, string> = Object.fromEntries(NEWS_TOPICS);
export const isTopic = (t: unknown): t is string => typeof t === "string" && t in TOPIC_LABEL;

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", reg: "®", trade: "™", bull: "•", middot: "·",
  eacute: "é", egrave: "è", aacute: "á", agrave: "à", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä", ccedil: "ç", deg: "°",
};

// &amp; &#39; &#x27; and the common named ones. Unknown names are left as they are.
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,8});/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return "";
      return String.fromCodePoint(n);
    }
    return NAMED[code.toLowerCase()] ?? m;
  });
}

function unCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

// Text of an XML element's content: CDATA opened, entities decoded once.
function xmlText(raw: string): string {
  const parts = raw.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/g);
  return parts.map((p) => (p.startsWith("<![CDATA[") ? unCdata(p) : decodeEntities(p))).join("");
}

// HTML to plain words: drop scripts, styles and tags, decode entities, collapse spaces.
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|iframe|noscript)[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/<[^>]*>/g, " ") // tags that were entity-encoded once
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// At most `max` letters, cut at a word, with an ellipsis when cut.
export function clip(s: string, max = SUMMARY_MAX): string {
  const t = s.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

export function summaryOf(html: string | null | undefined): string | null {
  if (!html) return null;
  const t = clip(stripHtml(html), SUMMARY_MAX);
  return t || null;
}

// Absolute http(s) address only (resolved against the feed's address when relative). Anything else: null.
export function safeUrl(raw: string | null | undefined, base?: string, httpsOnly = false): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s || s.length > 1000 || /\s/.test(s)) return null;
  try {
    const u = base ? new URL(s, base) : new URL(s);
    if (u.protocol !== "https:" && (httpsOnly || u.protocol !== "http:")) return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function parseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = Date.parse(raw.trim().replace(/\s+/g, " "));
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  if (d.getUTCFullYear() < 1990) return null;
  return d.toISOString();
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? decodeEntities(m[2] ?? m[3] ?? "") : null;
}

// Content of the first <name ...>...</name> (namespace prefixes allowed as written), or null.
function child(block: string, names: string[]): string | null {
  for (const n of names) {
    const esc = n.replace(":", "\\:");
    const m = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc}\\s*>`, "i").exec(block);
    if (m) return (m[1] ?? "");
  }
  return null;
}

function tags(block: string, name: string): string[] {
  return block.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
}

function blocks(xml: string, name: string): { attrs: string; body: string }[] {
  const out: { attrs: string; body: string }[] = [];
  const re = new RegExp(`<${name}(\\s[^>]*)?>([\\s\\S]*?)</${name}\\s*>`, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && out.length < MAX_ITEMS) out.push({ attrs: m[1] ?? "", body: (m[2] ?? "") });
  return out;
}

const AUDIO = /^audio\/[a-z0-9.+-]{1,40}$/i;
function audioOf(url: string | null, type: string | null, base: string | undefined) {
  const u = safeUrl(url, base, true);
  if (!u) return { audio_url: null, audio_type: null };
  const t = (type ?? "").trim().toLowerCase();
  if (AUDIO.test(t)) return { audio_url: u, audio_type: t };
  if (!t && /\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?|$)/i.test(u)) {
    const ext = (/\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?|$)/i.exec(u)![1] ?? "").toLowerCase();
    const map: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav" };
    return { audio_url: u, audio_type: map[ext] };
  }
  return { audio_url: null, audio_type: null };
}

function finish(item: Partial<FeedItem> & { rawTitle: string | null }): FeedItem | null {
  const title = item.rawTitle ? clip(stripHtml(xmlText(item.rawTitle)), TITLE_MAX) : "";
  if (!title || !item.link) return null;
  const guid = (item.guid && item.guid.trim().slice(0, 500)) || item.link;
  return {
    guid,
    title,
    link: item.link,
    published_at: item.published_at ?? null,
    summary: item.summary ?? null,
    audio_url: item.audio_url ?? null,
    audio_type: item.audio_type ?? null,
  };
}

// Reads an RSS 2.0, RSS 1.0 (RDF) or Atom document. Never throws; a document it can't read gives no items.
export function parseFeed(xml: string, feedUrl?: string): ParsedFeed {
  const doc = String(xml ?? "").replace(/^﻿/, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "");
  const isAtom = /<feed[\s>]/i.test(doc) && !/<rss[\s>]/i.test(doc);
  const isRdf = /<rdf:RDF[\s>]/i.test(doc);
  const format: ParsedFeed["format"] = isAtom ? "atom" : isRdf ? "rdf" : "rss";
  const head = doc.split(/<(item|entry)[\s>]/i)[0] ?? "";
  const rawFeedTitle = child(head, ["title"]);
  const title = rawFeedTitle ? clip(stripHtml(xmlText(rawFeedTitle)), 120) || null : null;
  const items: FeedItem[] = [];
  const seen = new Set<string>();

  if (isAtom) {
    for (const { body: b } of blocks(doc, "entry")) {
      const links = tags(b, "link");
      const alt = links.find((t) => !attr(t, "rel") || attr(t, "rel") === "alternate");
      const enc = links.find((t) => attr(t, "rel") === "enclosure");
      const content = child(b, ["summary", "content", "media:description"]);
      const it = finish({
        rawTitle: child(b, ["title"]),
        link: safeUrl(alt ? attr(alt, "href") : null, feedUrl) ?? undefined,
        guid: xmlText(child(b, ["id"]) ?? "").trim() || undefined,
        published_at: parseDate(xmlText(child(b, ["published", "updated"]) ?? "")),
        summary: content ? summaryOf(xmlText(content)) : null,
        ...audioOf(enc ? attr(enc, "href") : null, enc ? attr(enc, "type") : null, feedUrl),
      });
      if (it && !seen.has(it.guid)) { seen.add(it.guid); items.push(it); }
    }
  } else {
    for (const { attrs, body: b } of blocks(doc, "item")) {
      const enc = tags(b, "enclosure")[0] ?? tags(b, "media:content").find((t) => AUDIO.test(attr(t, "type") ?? ""));
      const rawLink = xmlText(child(b, ["link"]) ?? "").trim();
      const guidTag = /<guid\b[^>]*>([\s\S]*?)<\/guid\s*>/i.exec(b);
      const guid = guidTag ? xmlText((guidTag[1] ?? "")).trim() : "";
      const permalink = guidTag && /isPermaLink\s*=\s*["']?true/i.test(guidTag[0]) ? safeUrl(guid, feedUrl) : null;
      const about = isRdf ? attr(attrs, "rdf:about") : null;
      const content = child(b, ["description", "content:encoded", "itunes:summary", "media:description"]);
      const it = finish({
        rawTitle: child(b, ["title"]),
        link: safeUrl(rawLink, feedUrl) ?? permalink ?? safeUrl(about, feedUrl) ?? undefined,
        guid: guid || undefined,
        published_at: parseDate(xmlText(child(b, ["pubDate", "dc:date", "published", "updated"]) ?? "")),
        summary: content ? summaryOf(xmlText(content)) : null,
        ...audioOf(enc ? attr(enc, "url") : null, enc ? attr(enc, "type") : null, feedUrl),
      });
      if (it && !seen.has(it.guid)) { seen.add(it.guid); items.push(it); }
    }
  }
  return { format, title, items };
}

// Is a source due for another read? (at most every 30 minutes)
export function isDue(lastFetchedAt: string | null, now = Date.now()): boolean {
  if (!lastFetchedAt) return true;
  const t = Date.parse(lastFetchedAt);
  return Number.isNaN(t) || now - t >= REFRESH_MINUTES * 60_000;
}

// "2 hours ago" style, plain words.
export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// The web address to show next to a source ("thehorse.com").
export function hostOf(url: string | null | undefined): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

// Latest, page 1 only: at most this many stories from one source, so one busy source can't fill the first page.
export const LATEST_PER_SOURCE = 3;

// Newest-first rows -> the first `size` rows, skipping a source's rows past `cap`. Order is kept.
export function capPerSource<T extends { source_id: string }>(rows: T[], cap = LATEST_PER_SOURCE, size = rows.length): T[] {
  const seen = new Map<string, number>(), out: T[] = [];
  for (const r of rows) {
    if (out.length >= size) break;
    const n = seen.get(r.source_id) ?? 0;
    if (n >= cap) continue;
    seen.set(r.source_id, n + 1);
    out.push(r);
  }
  return out;
}

// Where page 2 starts after a capped page 1, so stories pushed off page 1 are never skipped: just after the newest
// pushed-off story (page 2 then leaves out what page 1 showed). Falls back to the last shown story's date.
export function afterCapCursor<T extends { id: string; published_at: string | null }>(all: T[], shown: T[]): string | null {
  const ids = new Set(shown.map((r) => r.id));
  const last = shown.at(-1)?.published_at ?? null;
  const pushed = all.find((r) => !ids.has(r.id));
  if (!pushed?.published_at || !last || Date.parse(pushed.published_at) <= Date.parse(last)) return last;
  return new Date(Date.parse(pushed.published_at) + 1).toISOString();
}
