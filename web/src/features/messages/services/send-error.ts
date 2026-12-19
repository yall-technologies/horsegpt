import "server-only";
import { isMissing } from "@core/data/safe";

export function sendError(error: { code?: string; message?: string }): { ok: false; error: string; missing?: boolean } {
  const m = error.message ?? "";
  if (isMissing(error)) return { ok: false, missing: true, error: "Messages aren't switched on yet. Nothing was sent." };
  if (m.includes("HG_RATE_LIMIT")) return { ok: false, error: "You've sent a lot of messages today. You can send more tomorrow." };
  if (m.includes("youth_rule")) return { ok: false, error: "Members under 18 can only message adults who are their linked parent." };
  if (m.includes("protected")) return { ok: false, error: "This member only takes new chats from people they follow." };
  if (m.includes("HG_NO_KEY")) return { ok: false, error: "They need to open Messages on their phone once before a sealed chat can start." };
  if (m.includes("HG_SEALED")) return { ok: false, error: "A sealed chat only takes locked messages, between two people." };
  if (m.includes("HG_VIEW_ONCE_OPENED")) return { ok: false, error: "You already opened this. View once opens one time." };
  if (m.includes("HG_VIEW_ONCE_MINE")) return { ok: false, error: "View once is for the people you sent it to." };
  if (m.includes("HG_BAD_TIMER")) return { ok: false, error: "Pick one of the timer choices." };
  if (m.includes("messages_off")) return { ok: false, error: "Messages are off for this member. A parent turned them off." };
  if (m.includes("HG_NOT_TEAM")) return { ok: false, error: "Only the page team can post updates. Reply to the page instead." };
  if (m.includes("HG_NOT_FOLLOWING")) return { ok: false, error: "Follow the page first." };
  if (m.includes("HG_NOT_MEMBER")) return { ok: false, error: "Only members can use this chat." };
  if (m.includes("HG_SELF")) return { ok: false, error: "This is your own page. Its messages are on the Inbox tab." };
  if (m.includes("HG_DM_NOT_ALLOWED")) return { ok: false, error: "You can't message this member." };
  if (m.includes("HG_TOO_LONG")) return { ok: false, error: "That's too long. Make it shorter and save again." };
  if (m.includes("HG_BAD_ATTACHMENT")) return { ok: false, error: "That file couldn't be added. Reload the page and send it again." };
  if (m.includes("HG_NOT_MEDIA")) return { ok: false, error: "Only photos and videos go in an album." };
  if (m.includes("HG_TOPIC_CLOSED")) return { ok: false, error: "This topic was closed while you were writing. Your words are still here." };
  if (m.includes("HG_NOT_ALLOWED")) return { ok: false, error: "You can't do that here." };
  return { ok: false, error: "Not sent. Check your signal and tap Send again." };
}
