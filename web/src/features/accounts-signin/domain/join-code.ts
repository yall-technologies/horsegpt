const AT = "@";
const USER_RE = /^[a-z0-9_]{3,24}$/;

export function joinHandle(code: string): string {
  return decodeURIComponent(code).trim();
}

export function isUsernameJoin(code: string): boolean {
  const safe = joinHandle(code);
  return safe.startsWith(AT) && USER_RE.test(safe.slice(AT.length).toLowerCase());
}

export function usernameFromJoin(code: string): string | null {
  if (!isUsernameJoin(code)) return null;
  return joinHandle(code).slice(AT.length).toLowerCase();
}
