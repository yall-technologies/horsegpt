// Screens that were built a second time. Each old address opens the screen that already existed, so there is one
// screen per job. proxy.ts reads this list; the Apps list leaves these out. Take a line out to undo it.
export const MOVED_SCREENS: Readonly<Record<string, string>> = {
  "/corral": "/feed",
  "/corral/new": "/feed/new",
  "/corral/groups": "/groups",
  "/corral/live": "/event/live",
  "/clubs": "/groups",
  "/invites": "/invite",
  "/learn/academy": "/learn/videos",
  "/rescue": "/community/rescue",
  "/herd": "/stock",
  "/watch": "/connect/cameras",
  "/today/sheet": "/today",
  "/haul": "/travel/haul",
  "/money/books": "/money",
  "/market/desk": "/market",
  "/clock": "/tools/timer",
  "/trails": "/ride/track",
  "/ride/drills": "/ride/log",
  "/racing/posttime": "/race-picks",
  "/pro": "/vet",
  "/showday": "/events",
  "/showday/packet": "/events",
  "/showoffice": "/producer",
  "/showoffice/gate": "/producer",
  "/crm/follow": "/people",
  "/crm/export": "/feed/contacts",
  "/statbook": "/results",
  "/barn/board": "/barn",
  "/vet/vault": "/care",
  "/breeding/row": "/breeding",
  "/papers": "/uploads",
  "/safety/family": "/parent/kids",
  "/safety/minors": "/parent",
};

export const movedTo = (path: string): string | undefined => (Object.hasOwn(MOVED_SCREENS, path) ? MOVED_SCREENS[path] : undefined);
export const hasMoved = (path: string): boolean => movedTo(path) !== undefined;
