// The words the travel screens use for each saved value. One list per column; the keys match the database checks.
export const PURPOSES = {
  show: "Show or rodeo", vet: "Vet visit", breeding: "Breeding", embryo_flush: "Embryo flush", foaling: "Foaling out", boarding: "Boarding",
  training: "Training", sale: "Sale", trail_ride: "Trail ride", moving: "Moving", other: "Something else",
} as const;
export const TRANSPORT = { own_rig: "I'm hauling", friend_rig: "Riding with a friend", hired: "A hauler is taking them" } as const;
export const PERSON_ROLES = {
  driver: "Driver", helper: "Helper", hauler: "Hauler", rider: "Rider", horse_owner: "Horse owner", follower: "Following along",
} as const;
export const PERSON_STATUS = { listed: "On the list", invited: "Asked", accepted: "Coming", declined: "Can't come" } as const;
export const HORSE_STATUS = { listed: "Not loaded", loaded: "Loaded", delivered: "Delivered" } as const;
export const STOP_REASONS = {
  rest: "Rest stop", overnight: "Overnight stay", fuel: "Fuel", pickup: "Pick up a horse", dropoff: "Drop off a horse", vet: "Vet", show: "Show grounds", other: "Other stop",
} as const;
export const UPDATE_KINDS = {
  left: "On the road", stopped: "Stopped for a break", back_on_road: "Back on the road", delay: "Running late", problem: "There's a problem", arrived: "Arrived",
  heading_home: "Heading home", home: "Home safe", loaded: "Horses loaded", delivered: "Horses delivered", note: "Note",
} as const;
export const ROAD_STATUS = { planned: "Not left yet", on_road: "On the road", arrived: "There", home: "Home" } as const;
export const PRICE_KINDS = { total: "for the haul", per_horse: "a horse", per_mile: "a mile", share_fuel: "Share the fuel", ask: "Ask me" } as const;
export const TRAILER_TYPES = {
  bumper_pull: "Bumper pull", gooseneck: "Gooseneck", stock: "Stock trailer", box_stall: "Box stalls", living_quarters: "Living quarters", van: "Horse van", any: "Any trailer",
} as const;
export const RIG_TYPES = {
  bumper_pull: "Bumper pull trailer", gooseneck: "Gooseneck trailer", stock: "Stock trailer", living_quarters: "Living quarters trailer", van: "Horse van",
  pickup: "Pickup truck", semi: "Semi truck", other: "Other",
} as const;
export const RIG_CHECKS = {
  tires: "Tires", spare: "Spare tire", floor: "Floor", bearings: "Wheel bearings", brakes: "Brakes", lights: "Lights", hitch: "Hitch and chains",
  oil: "Oil and fluids", registration: "Registration", inspection: "Inspection", insurance: "Insurance", other: "Something else",
} as const;
export const HAUL_STATUS = {
  asked: "Waiting for a price", quoted: "Price sent", accepted: "Agreed", declined: "Said no", cancelled: "Called off", done: "Done",
} as const;
export const FIX_FIELDS = {
  name: "Name", city: "Town", phone: "Phone", website: "Website", stalls: "Number of stalls", price_note: "Price", notes: "Notes", closed: "This place is closed",
} as const;

export const pairs = <T extends Record<string, string>>(words: T) => Object.entries(words) as [keyof T & string, string][];
export const isKey = <T extends Record<string, string>>(words: T, v: unknown): v is keyof T & string => typeof v === "string" && Object.hasOwn(words, v);
export const wordFor = (words: Record<string, string>, v: string | null | undefined) => (v ? words[v] ?? v : "");
