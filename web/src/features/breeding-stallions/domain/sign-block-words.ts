/** me: I'm under 18. owner: the stallion's owner is. no_parent: the person who asked is, with no parent linked. */
export type SignBlock = "me" | "owner" | "no_parent";
export const SIGN_BLOCK_WORDS: Record<SignBlock, string> = {
  me: "You are under 18, so a linked parent signs this. It shows on their Breeding page.",
  owner: "The stallion's owner is under 18, so only their linked parent can sign this.",
  no_parent: "The person who asked is under 18. A contract can be sent once their parent is linked to their account.",
};
