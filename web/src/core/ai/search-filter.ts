// Drops web results that share no word with the question (an unrelated page ranked first). Pure.
const BARE_3 = 3;
const STOP = new Set(["the", "and", "for", "who", "what", "when", "where", "which", "how", "does", "did", "was", "were", "are", "with", "from", "that", "this", "have", "has", "his", "her", "their", "about", "tell", "give", "show", "list", "latest", "best"]);

export function queryWords(queries: string[]): string[] {
  const words = queries.join(" ").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= BARE_3 && !STOP.has(w));
  const named = words.filter((w) => !/^\d+$/.test(w)); // a year alone is not enough to match
  return [...new Set(named.length ? named : words)];
}

export function relevantHits<T extends { title: string; url: string; text: string }>(hits: T[], queries: string[]): T[] {
  const words = queryWords(queries);
  if (!words.length) return hits;
  return hits.filter((h) => {
    const hay = `${h.title} ${h.url} ${h.text}`.toLowerCase();
    return words.some((w) => hay.includes(w));
  });
}
