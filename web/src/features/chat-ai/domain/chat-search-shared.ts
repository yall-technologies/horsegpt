// Shapes and small steps for searching past chats, used by the action and the screen.
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 300;
export type ChatHit = { conversation_id: string; title: string; message_id: string; snippet: string };
export type SnippetPart = { text: string; hit: boolean };

const HIT = /<b>(.*?)<\/b>/gs;

// The database marks found words with <b>. They become parts, so message text is never treated as page code.
export function snippetParts(snippet: string): SnippetPart[] {
  const parts: SnippetPart[] = [];
  let at = 0;
  for (const m of snippet.matchAll(HIT)) {
    if (m.index > at) parts.push({ text: snippet.slice(at, m.index), hit: false });
    parts.push({ text: m[1] ?? "", hit: true });
    at = m.index + m[0].length;
  }
  if (at < snippet.length) parts.push({ text: snippet.slice(at), hit: false });
  return parts;
}

// One line per chat, best match first.
export function onePerChat(hits: ChatHit[]): ChatHit[] {
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.conversation_id) && !!seen.add(h.conversation_id));
}
