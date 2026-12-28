const WORDS: readonly [RegExp, string][] = [
  [/HG_TOO_MANY: pins/, "Your pins are full. Take one off first."],
  [/HG_TOO_MANY: apps/, "You've made as many apps as one member can. Delete one first."],
  [/HG_TOO_MANY: entries/, "This app is full. Delete some old entries first."],
  [/HG_TOO_MANY: reviews/, "That's all the reviews you can write today. Try again tomorrow."],
  [/HG_OFF/, "This is switched off right now."],
  [/HG_WAITING/, "This version is being checked. Take it back first, then change it."],
  [/HG_BAD_VALUE: nothing new to share/, "Change something first. This version is already shared."],
  [/HG_BAD_VALUE: nothing filled in/, "Fill in at least one box first."],
  [/HG_BAD_VALUE: parts/, "One of the parts isn't finished. Check that each has a name and, for a pick list or checklist, at least one line."],
  [/HG_BAD_VALUE: your own app/, "You can't review an app you made."],
  [/HG_BAD_VALUE: reason/, "Write a longer reason."],
  [/HG_BAD_VALUE: horse/, "Pick a horse you can see."],
  [/HG_STALE/, "Someone else changed this list. Open the page again."],
  [/HG_CHANGED/, "The maker changed this after you opened it, so nothing was decided. Open the page again and read it first."],
  [/HG_NEEDS_OTHER: about your own/, "This is about something of yours. Somebody else on staff has to settle it."],
  [/HG_NEEDS_OTHER/, "You made this app. Somebody else on staff has to say yes to it."],
  [/HG_NOT_OPEN/, "This was already settled. Open the page again."],
  [/HG_NOT_FOUND/, "This app isn't here anymore."],
  [/Only the Owner/, "Only the Owner can do that."],
];

/** What the database refused, in words a member can act on. */
export function plainAppError(message: string): string {
  const named = /HG_BAD_VALUE: (fill in .+|.+ must be a number)$/.exec(message)?.[1];
  if (named) return `${named.charAt(0).toUpperCase()}${named.slice(1)}.`;
  return WORDS.find(([re]) => re.test(message))?.[1] ?? "That didn't save. Try again in a minute.";
}
