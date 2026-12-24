// An opened invite stays on this device, so the person who sent it is still credited when someone comes back later to join.
export const INVITE_COOKIE = "hg_invite";
const CODE = /^@?[A-Za-z0-9_-]{3,40}$/;

export const asInviteCode = (v: unknown): string | null => (typeof v === "string" && CODE.test(v) ? v : null);

/** Which invite to keep. "first": the one opened first, while it still works. "last": the newest one. */
export function inviteToKeep(kept: string | null, keptWorks: boolean, opened: string, touch: string): string {
  return touch !== "last" && kept && keptWorks ? kept : opened;
}
