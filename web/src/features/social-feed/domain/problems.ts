// The database's short answers in plain words. A limit it names ("HG_RATE_LIMIT: 3 at most") is shown as it is set today.
const WORDS: Record<string, string> = {
  HG_NOT_YOURS: "You can't change that one.",
  HG_NOT_FOUND: "That isn't here any more. Reload the page.",
  HG_TOO_LONG: "That's too long. Make it shorter and send it again.",
  HG_TOO_MANY_FILES: "That's more photos or videos than one post can hold.",
  HG_EMPTY: "Write something or add a photo first.",
  HG_BAD_POLL: "A poll needs at least two answers.",
  HG_BAD_TIME: "Pick a day and time that hasn't passed yet.",
  HG_NO_LINKS: "This group doesn't allow links in posts. Take the link out and send it again.",
  HG_NOT_MEMBER: "Join the group first, then post in it.",
  HG_DM_NOT_ALLOWED: "You can't post in this group: members under 18 are only in groups with people they already know.",
  HG_CLOSED: "That's closed now.",
  HG_SAME_NAME: "You already have a list with that name.",
  HG_TOO_YOUNG: "Contact details are never shared for members under the age set by HorseGPT.",
  HG_OPTED_OUT: "You opted out of sharing with every business. Change that on Who has me first.",
  HG_ANSWER_ALL: "Answer every question first.",
  HG_NO_PLAN: "Set your monthly price first, and share it with everyone or your followers.",
  HG_MEMBERS_FIRST: "This group is for paying members. Join the membership first.",
  HG_NO_NAMELESS: "This group doesn't allow posts without a name.",
  HG_NO_REMIX: "That sound or video can't be used. Its owner may have turned that off.",
  HG_LIVE_AGE: "You're not old enough to go live yet.",
  HG_LIVE_FOLLOWERS: "You need a few more followers before you can go live.",
  HG_GUEST_AGE: "Somebody under 18 can only be on a live with people they're allowed to message, and that goes for every guest and helper on it.",
  HG_LIVE_BIRTHDAY: "Add your birthday to your account first. It isn't shown to anybody.",
  HG_FOLDER_AGE: "Somebody under 18 can only be on a shared folder with people they're allowed to message.",
  HG_LEFT: "They left this folder and said no to coming back.",
  HG_WORDS: "That has words this community doesn't allow. Change it and send it again.",
  HG_ONE_NOTE: "You already added a note to this post.",
  HG_BOOSTS_USED: "You've used this week's boosts. New ones come as the old ones turn a week old.",
  HG_BOOSTED: "You already boosted this post.",
  HG_BAD_LINK: "A link must start with https://, or be a phone number for a call button.",
};
const LIMIT = /HG_RATE_LIMIT: (\d+) at most/;
export const TRY_AGAIN = "That didn't go through. Check your signal and try again.";

export function problemText(message: string | undefined, daily = "You've done that a lot today. Try again tomorrow."): string {
  const text = message ?? "";
  const cap = LIMIT.exec(text);
  if (cap) return `You already have ${cap[1]}, which is the most. Take one out first.`;
  if (/_LIMIT/.test(text)) return daily;
  const code = /HG_[A-Z_]+/.exec(text)?.[0];
  return (code && WORDS[code]) || TRY_AGAIN;
}
