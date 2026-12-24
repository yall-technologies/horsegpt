// Screens that were built a second time. Each old address opens the screen that already existed, so there is one
// screen per job. next.config.ts reads this list; the Apps list leaves these out. Take a line out to undo it.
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
  "/statbook": "/results",
  "/barn/board": "/barn",
  "/vet/vault": "/care",
  "/breeding/row": "/breeding",
  "/papers": "/uploads",
  "/safety/family": "/parent/kids",
  "/safety/minors": "/parent",
};

export const hasMoved = (path: string): boolean => Object.hasOwn(MOVED_SCREENS, path);

// Not permanent: browsers keep a permanent one for good, which would make an undo impossible.
export const movedRedirects = () =>
  Object.entries(MOVED_SCREENS).map(([source, destination]) => ({ source, destination, permanent: false }));
