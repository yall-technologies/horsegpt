import { z } from "zod";

// HorseGPT chat's "send a message" action (BarnLine BL-16, screen M15). Pure, so it is unit tested
// (tests/unit/messages-ai-send.test.mjs). It sends to someone, so it is never automatic: the chat shows the draft card
// and nothing is sent until the member taps Send. The action writes one message and reads no message text.
export const AI_SEND_SPEC = { key: "send_message", label: "Send a message", area: "messages", risk: "confirm", reach: "sends" } as const;

export const AI_SEND_DESCRIBE =
  "Draft a message from the member to one person (by name or @handle), one of their groups (by group name), or all followers of a page they own (by page name). The member sees the draft card and taps Send; nothing is sent before that. Never invent what the member wants to say: use their words.";

export const AI_SEND_TEXT_MAX = 2000;
export const AI_SEND_NAME_MAX = 120;

export const aiSendInput = z.object({
  to: z.string().trim().min(1).max(AI_SEND_NAME_MAX).describe("Who: a person's name or @handle, a group name, or a page name"),
  where: z.enum(["person", "group", "page_followers"]).describe("person, group, or page_followers"),
  text: z.string().trim().min(1).max(AI_SEND_TEXT_MAX).describe("The message, in the member's words"),
});
export type AiSendInput = z.infer<typeof aiSendInput>;

const norm = (s: string) => s.toLowerCase().replace(/^@/, "").replace(/\s+/g, " ").trim();

/** One match by the member's words: an exact name wins, else the only name that contains the words. */
export function pickOne<T extends { name: string }>(rows: T[], said: string): T | "many" | null {
  const w = norm(said);
  const exact = rows.filter((r) => norm(r.name) === w);
  if (exact.length === 1) return exact[0] ?? null;
  if (exact.length > 1) return "many";
  const part = rows.filter((r) => norm(r.name).includes(w));
  if (part.length > 1) return "many";
  return part[0] ?? null;
}
