/** What the database's answers mean on the owner's screens. */
export const SITE_WORDS: Record<string, string> = {
  HG_ADDRESS_TAKEN: "Somebody already has that address. Try another.",
};

/** What a visitor reads when the contact form is refused. */
export const LEAD_WORDS: Record<string, string> = {
  HG_DAY_LIMIT: "That's the most messages for one day. Call instead, or try again tomorrow.",
  HG_NOT_FOUND: "This website isn't taking messages right now.",
};

/** What a member reads when the question about a stallion is refused. */
export const ASK_WORDS: Record<string, string> = {
  HG_ASK_PARENT: "Ask your parent to send this question for you.",
  HG_NOT_FOUND: "This website isn't taking questions right now.",
};
export const YOUNG_WRITER = "Ask your parent to write this message for you.";

/** What stopped an old page from being read in. */
export const IMPORT_WORDS: Record<string, string> = { HG_DAY_LIMIT: "That's the most old pages for one day. Try again tomorrow." };
