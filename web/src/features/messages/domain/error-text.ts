import { YOUTH_RULE_TEXT } from "../../../../lib/social-core.ts";

export const PARENT_OFF_TEXT = "A parent turned these messages off. A linked parent can turn them back on from their own account.";
const WAIT_TEXT = "They haven't answered yet. You can write again once they do.";
const PAGE_MOVED_TEXT = "This chat is closed. Someone new runs the page now, or the page is gone.";
const NO_SIGNAL = "Not sent. Check your signal and tap Send again.";

/** Why this member can't write here, in plain words. Null means they can. */
export function whyClosed(code: string): string | null {
  switch (code) {
    case "ok": return null;
    case "youth_rule": return YOUTH_RULE_TEXT;
    case "parent_off": return PARENT_OFF_TEXT;
    case "page_moved": return PAGE_MOVED_TEXT;
    case "request_wait": return WAIT_TEXT;
    case "not_member": return "You aren't in this chat any more.";
    default: return "You can't send messages here right now.";
  }
}

const limit = (message: string) => /\d+/.exec(message.split(":").slice(1).join(":"))?.[0] ?? "";
const WORDS: readonly [string, (m: string) => string][] = [
  ["youth_rule", () => YOUTH_RULE_TEXT],
  ["parent_off", () => PARENT_OFF_TEXT],
  ["page_moved", () => PAGE_MOVED_TEXT],
  ["request_wait", () => WAIT_TEXT],
  ["people_i_know", () => "This member only gets messages from people they know."],
  ["HG_DM_NOT_ALLOWED", () => "You can't message this member."],
  ["HG_NOT_MEMBER", () => "You aren't in this chat any more."],
  ["HG_RATE_LIMIT", (m) => `That's the limit of ${limit(m)} for one day. Try again tomorrow.`],
  ["HG_TOO_LONG", (m) => `That's too long. Keep it under ${limit(m)} letters.`],
  ["HG_NO_CHANGE", () => "This message can't be changed any more. You can still delete it."],
  ["HG_TOO_LATE", (m) => `A message can be changed for ${limit(m)} minutes after sending. You can still delete it.`],
  ["HG_TOO_MANY_FILES", (m) => `One message holds up to ${limit(m)} files.`],
  ["HG_PIN_LIMIT", (m) => `You can pin up to ${limit(m)}. Unpin one first.`],
  ["HG_SCHED_LATE", () => "Its time had passed by too long, so it wasn't sent."],
  ["HG_LATER_LIMIT", (m) => `You have ${limit(m)} waiting already. Cancel one first.`],
  ["HG_REPLY_LIMIT", (m) => `A page keeps up to ${limit(m)} replies. Remove one first.`],
  ["HG_BAD_TIME", (m) => `Pick a time in the next ${limit(m)} days.`],
  ["HG_BAD_POLL", (m) => `Write a question and at least two choices, up to ${limit(m)}.`],
  ["HG_BAD_CARD", () => "That couldn't be shared. Pick it from the list again."],
  ["HG_BAD_ATTACHMENT", () => "The file didn't come through. Add it again."],
  ["HG_NOT_FOLLOWING", () => "A page can write first only to people who follow it."],
  ["HG_CLOSED", () => "Voting is closed."],
  ["HG_EMPTY", () => "Write a message first."],
  ["HG_OFF", () => "This is turned off right now."],
  ["HG_NO_WORDS", () => "There are no words to change in that message."],
  ["HG_NOT_FOUND", () => "That's no longer here."],
  ["HG_NOT_ALLOWED", () => "Only the people who run this can do that."],
  ["HG_ADULTS_ONLY", () => "An adult starts a group. Ask a parent, coach or trainer to start it and add you."],
];

/** A database answer in words a member can act on. */
export const errorText = (message: string, fallback = NO_SIGNAL): string => WORDS.find(([code]) => message.includes(code))?.[1](message) ?? fallback;
/** These need a change from the member, so sending the same thing again won't help. */
export const isFinal = (message: string): boolean => /HG_|youth_rule/.test(message);
