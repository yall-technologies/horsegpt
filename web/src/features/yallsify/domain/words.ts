/** What the database's answers mean on the owner's screens. */
export const SITE_WORDS: Record<string, string> = {
  HG_ADDRESS_TAKEN: "Somebody already has that address. Try another.",
};

/** What a visitor reads when the contact form is refused. */
export const LEAD_WORDS: Record<string, string> = {
  HG_DAY_LIMIT: "That's the most messages for one day. Call instead, or try again tomorrow.",
  HG_NOT_FOUND: "This website isn't taking messages right now.",
};

/** What stopped an old page from being read in. */
export const IMPORT_WORDS: Record<string, string> = { HG_DAY_LIMIT: "That's the most old pages for one day. Try again tomorrow." };
