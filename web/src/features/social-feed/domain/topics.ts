const TOPIC = /^[\p{L}\p{N}_]{2,40}$/u;

/** A tag from an address or a box, without its #, or null when it can't be one. */
export function topicOf(v: string | undefined): string | null {
  const t = (v ?? "").trim().replace(/^#/, "").toLowerCase();
  return TOPIC.test(t) ? t : null;
}

export type Hub = { name: string; topics: string[] };
/** Reads the "Topic hubs" setting: "Name: tag, tag; Name: tag". A hub that doesn't fit is left out. */
export function hubsOf(text: string): Hub[] {
  return text.split(/[;\n]/).flatMap((line) => {
    const [name, rest] = line.split(":");
    const topics = (rest ?? "").split(",").flatMap((t) => topicOf(t) ?? []);
    return name?.trim() && topics.length ? [{ name: name.trim(), topics }] : [];
  });
}
