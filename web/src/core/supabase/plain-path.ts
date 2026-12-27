/**
 * True for a plain file address: folders and a name, with no "." or ".." step, backslash, % or hidden character.
 * Asked just before a file is opened with the server's own key. The database has the same check (plain_path).
 */
export const plainPath = (path: string): boolean =>
  !/(^|\/)\.{1,2}(\/|$)|[\\%\p{Cc}]/u.test(path);
