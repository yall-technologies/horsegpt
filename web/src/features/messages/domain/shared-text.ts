// What another app shared (title, words, link) as one message: each part once, in that order.
export function sharedText(p: { title?: string; text?: string; url?: string }, max: number): string {
  const parts = [p.title, p.text, p.url].map((x) => (x ?? "").trim()).filter(Boolean);
  return [...new Set(parts)].join("\n").slice(0, max);
}
