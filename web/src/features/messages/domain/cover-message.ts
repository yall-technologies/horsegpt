import type { ChatMessage } from "./types";

/** Covers every part of a message somebody typed: the words, the words it answers, a card's title and choices, and a file's name and description. */
export function coverMessage<T extends Pick<ChatMessage, "body" | "reply" | "card" | "attachments">>(m: T, clean: (text: string) => string): T {
  const part = <V extends string | null | undefined>(v: V) => (v ? clean(v) : v) as V;
  return {
    ...m, body: part(m.body), reply: m.reply && { ...m.reply, body: part(m.reply.body) },
    card: m.card && { ...m.card, title: part(m.card.title), sub: part(m.card.sub), options: m.card.options?.map(clean) },
    attachments: m.attachments.map((a) => ({ ...a, name: part(a.name), alt: part(a.alt) })),
  };
}
