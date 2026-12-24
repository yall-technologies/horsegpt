const AREA = /^[a-z][a-z0-9-]{0,39}$/;
// Letters and digits mixed in a long word is an id or a code, never a part of the app.
const LOOKS_LIKE_ID = /^(?=.*\d)[a-z0-9-]{16,}$/;

/** The part of the app an address belongs to: "/horses/a-1234?x=1" is "page:horses". Ids, names and searches are dropped. */
export function signalArea(path: string): string {
  const [first = "", second = ""] = (path.split(/[?#]/)[0] ?? "").split("/").filter(Boolean);
  const isApi = first === "api";
  const name = isApi ? second : first;
  const known = AREA.test(name) && !LOOKS_LIKE_ID.test(name);
  return `${isApi ? "api" : "page"}:${known ? name : name ? "other" : "home"}`;
}
