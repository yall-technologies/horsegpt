// The database refuses with a short code. These are the same refusals in plain words, for every admin and support form.
const WORDS: readonly (readonly [string, string])[] = [
  ["HG_ADMIN_ONLY", "Only an admin can do that. Sign in again."],
  ["HG_OWNER_ONLY", "Only the Owner can do that."],
  ["HG_MONEY_ON", "Only the Owner can let money move, by pressing Save twice on the switch's own page. It can't be planned or asked for."],
  ["HG_MONEY_STOP", "A stop on money can't be lifted this way. The Owner turns it off on its own page, by pressing Save twice."],
  ["HG_REASON", "Write a longer reason. It goes in the audit log."],
  ["HG_CHANGED", "Somebody else changed this while you had it open. Reload to see the new value, then try again."],
  ["HG_NOT_FOUND", "That isn't here anymore. Reload the page."],
  ["HG_NOT_OPEN", "That is already settled. Reload the page."],
  ["HG_ENDED", "This look is over. Start a new one."],
  ["HG_MINOR", "Only an adult's account can be looked at."],
];
const OWN_WORDS = /HG_(?:BAD_VALUE|NOT_ALLOWED|WORDS|LIMIT)[A-Z_]*:\s*(.+)$/;

/** What to tell the person when a save is refused. Never shows a code or anything the database keeps to itself. */
export function plainRefusal(message: string | undefined): string {
  const said = message ?? "";
  const known = WORDS.find(([code]) => said.includes(code));
  if (known) return known[1];
  const own = OWN_WORDS.exec(said);
  return own ? `That doesn't fit: ${own[1]}.` : "It didn't save. Nothing changed. Try again.";
}
