// One set of books: the member's own, one barn's, or one somebody lets them look at. The address carries it as ?book=.
export type Book = { key: string; ownerId: string; barnId: string | null; name: string; canChange: boolean; role: string; shareId: string | null; closedThrough: string | null };

export const OWN_BOOK = "me";
export const bookKey = (b: { barnId: string | null; shareId: string | null }) => (b.shareId ? `s-${b.shareId}` : b.barnId ? `b-${b.barnId}` : OWN_BOOK);

/** The same address in the same set of books. Own books need nothing in the address. */
export function inBook(path: string, book: { key: string }): string {
  if (book.key === OWN_BOOK) return path;
  const [before = path, hash] = path.split("#");
  return `${before}${before.includes("?") ? "&" : "?"}book=${encodeURIComponent(book.key)}${hash ? `#${hash}` : ""}`;
}
export type HorseChoice = { id: string; name: string };
