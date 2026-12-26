import type { ChatHead } from "./types";

/** The page behind a chat: a member, a page, a group or a barn. */
export function aboutLink(head: Pick<ChatHead, "kind" | "link" | "my_page">, handle: string | null): string | null {
  if (head.kind === "direct") return handle ? `/members/${handle}` : null;
  if (head.kind === "group") return head.link ? `/groups/${head.link}` : null;
  return head.link ? `/profiles/${head.link}` : null;
}
