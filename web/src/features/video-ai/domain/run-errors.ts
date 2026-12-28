// The database refuses with a code (HG_...). These are the words a member reads.
const WORDS: Record<string, string> = {
  HG_PARENT_NEEDED: "Riders under 13 need a parent linked first. Until then a run stays on Only me.",
  HG_PARENT_SET: "Your parent chose who sees this run. Ask them to open it up.",
  HG_NEEDS_HORSE: "Pick the horse first. Its team is who would see the run.",
  HG_NOT_YOUR_HORSE: "Pick one of your horses.",
  HG_NOT_YOUR_VIDEO: "Add a video you sent yourself.",
  HG_NO_VIDEO: "The video didn't arrive. Send it again.",
  HG_ORDER: "The finish has to come after the start.",
  HG_NEEDS_MARK: "The start and finish can be moved, but not taken off.",
  HG_BAD_TIME: "Type the time in seconds, like 17.342.",
  HG_BAD_REPLY: "That comment is gone. Reload the page.",
  HG_VOICE_YOUNG: "Write a comment instead. Voice notes to riders under 18 are for their parent and coach.",
  HG_TOO_LONG: "That voice note is too long.",
  HG_COMMENT_LIMIT: "That's a lot of comments for one day. Try again tomorrow.",
  HG_REPORT_LIMIT: "That's a lot of reports for one day. Try again tomorrow.",
  HG_OWN_ITEM: "This run is yours.",
  HG_BAD_REASON: "Pick a reason.",
  HG_OFF: "This is switched off right now.",
  HG_TAKEN: "Somebody already claimed this clip.",
  HG_PAID_CLIP: "Clips with a fee aren't open yet.",
  HG_NOT_FOUND: "That isn't available to you.",
  HG_PROOF_NEEDED: "Write down the proof first.",
  HG_NOT_CLEARED: "The licence isn't cleared, so it can't be turned on.",
  HG_REASON_NEEDED: "Write a reason. It goes in the log.",
  HG_BAD_SIZES: "Each size needs a name and its turns in feet, across and up.",
  HG_NOT_OPEN: "Somebody already answered this one.",
  HG_ADMIN_ONLY: "Only staff can do this.",
};
export const RUN_SAVE_FAILED = "That didn't save. Check your signal and try again.";

export function runErrorWords(message: string | null | undefined): string {
  const code = /HG_[A-Z_]+/.exec(message ?? "")?.[0];
  return (code && WORDS[code]) || RUN_SAVE_FAILED;
}
