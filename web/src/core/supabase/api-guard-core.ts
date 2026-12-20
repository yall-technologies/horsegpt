// Pure 401/403 decisions for API doors. No cookies, so unit tests can call these directly.

export function memberStatus(signedIn: boolean): 401 | null {
  return signedIn ? null : 401;
}

export function adminStatus(signedIn: boolean, isAdmin: boolean): 401 | 403 | null {
  if (!signedIn) return 401;
  if (!isAdmin) return 403;
  return null;
}
