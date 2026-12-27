// Text lengths and choice lists the database itself checks (20261226090600). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 120, from: 300, condition: 2000, note: 2000, foster: 1500, phone: 40, email: 160, city: 80, terms: 8000, handle: 40, place: 160, contact: 300, story: 3000, program: 160, does: 500, url: 500, reason: 500 } as const;
export const LIST = { horses: 500, notes: 300, fosters: 200, agreements: 50, retired: 200, help: 30, programs: 500, own: 200 } as const;
export const SPACES_MOST = 1000, HORSES_MOST = 10_000, TERMS_LEAST = 20, NAME_LEAST = 3;
export const STAGE = { intake: "Just came in", vet_check: "Vet check", rehab: "Getting healthy", training: "In training", ready: "Ready for a home", pending: "Home picked, not signed yet", adopted: "Adopted", sanctuary: "Staying for good", passed: "Passed away" } as const;
export type StageKey = keyof typeof STAGE;
/** Stages a person picks. Pending is set by sending an agreement. */
export const PICK_STAGE: readonly StageKey[] = ["intake", "vet_check", "rehab", "training", "ready", "adopted", "sanctuary", "passed"];
/** Stages where the horse no longer needs a home. */
export const SETTLED: readonly string[] = ["adopted", "sanctuary", "passed"];
export const CAME = { owner_surrender: "Given up by the owner", seizure: "Taken by the law", auction: "From an auction", stray: "Found loose", transfer: "From another rescue", born_here: "Born here", other: "Another way" } as const;
export const NOTE = { vet: "Vet", farrier: "Farrier", dental: "Teeth", feed: "Feed", training: "Training", check_in: "Check-in", other: "Other" } as const;
export const FOSTER = { open: "Has room", full: "Full", paused: "Taking a break" } as const;
export const RETIRED = { living: "Retired", moved: "Moved away", passed: "Passed away" } as const;
export const NEED = { hay: "Hay or feed", vet: "Vet care", farrier: "Farrier", dental: "Teeth", gelding: "Getting gelded", board: "A place to stay", transport: "Hauling", rehome: "A new home", euthanasia: "Humane euthanasia", disaster: "Fire, flood or storm", other: "Something else" } as const;
export const ASK = { open: "Still looking", helped: "Got help", closed: "Not needed now" } as const;
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
export const wordOf = (list: Record<string, string>, key: string | null) => (key ? list[key] ?? key : null);
