export type BookFields = { url: string; title: string; organization: string; publisher: string; year: number | null; replaces: string | null };

const TITLE_MIN = 2, TITLE_MAX = 200, NAME_MAX = 120, URL_MAX = 500, YEAR_MIN = 1900, YEAR_MAX = 2100;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The "Add a rulebook" form, checked before anything is fetched. */
export function parseBook(get: (key: string) => string): BookFields | { error: string } {
  const said = (key: string) => get(key).trim();
  const url = said("url"), title = said("title"), organization = said("organization"), publisher = said("publisher"), year = said("year"), replaces = said("replaces");
  if (!/^https:\/\/\S+$/.test(url) || url.length > URL_MAX) return { error: "Paste the PDF's address. It starts with https://" };
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) return { error: "Write the book's name, like WPRA Rule Book 2027." };
  if (!/^[A-Za-z]{2,12}$/.test(organization)) return { error: "Write the association's short name, like WPRA." };
  if (publisher.length < TITLE_MIN || publisher.length > NAME_MAX) return { error: "Write the association's full name." };
  const y = year ? Number(year) : null;
  if (y !== null && !(Number.isInteger(y) && y >= YEAR_MIN && y <= YEAR_MAX)) return { error: "Write the year with four digits, like 2027." };
  if (replaces && !UUID.test(replaces)) return { error: "Reload the page and pick the older book again." };
  return { url, title, organization, publisher, year: y, replaces: replaces || null };
}
