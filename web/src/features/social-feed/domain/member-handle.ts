// A member handle is a random 12-character code (lower-case letters and digits). Member numbers are not addresses.
export const HANDLE_RE = /^[a-z0-9]{12}$/;
export const isHandle = (s: string) => HANDLE_RE.test(s);
// Old numeric member address (/members/12): only the owner (or an admin) is sent on to the new address.
export const isOldMemberNumber = (s: string) => /^\d{1,12}$/.test(s);
export const memberHref = (handle: string | null | undefined, sub = "") => (handle ? `/members/${handle}${sub}` : "");
