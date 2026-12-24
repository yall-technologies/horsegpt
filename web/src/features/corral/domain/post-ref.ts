export type SentPost = { ref: string; sent: string };

/** One ID for each post: sharing the same words and choices again keeps it, so a post that did save isn't saved twice. */
export function postRef(before: Partial<SentPost>, choices: readonly (readonly [string, unknown])[], fresh: () => string): SentPost {
  const sent = JSON.stringify(choices);
  return { ref: before.ref && before.sent === sent ? before.ref : fresh(), sent };
}
