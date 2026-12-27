// Text lengths and choice lists the database itself checks (20261226090500). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 80, short: 80, about: 1000, title: 120, dose: 80, clinic: 120, note: 1000, place: 200, chip: 40, phone: 40, keep: 1500, insurance: 300, house: 3000, reach: 300, handle: 40 } as const;
export const LIST = { pets: 200, care: 300, soon: 40, sits: 60, lost: 100, rows: 40 } as const;
export const DAYS_MOST = 3650, POUNDS_MOST = 1000;
export const SEX = { male: "Male", neutered: "Male, neutered", female: "Female", spayed: "Female, spayed" } as const;
export const SEEN_BY = { members: "Anyone on HorseGPT", private: "Only me and my farm" } as const;
export const CARE = {
  vaccine: "Shot", vet: "Vet visit", medicine: "Medicine", flea_tick: "Flea and tick", heartworm: "Heartworm", groom: "Grooming", weight: "Weight", feeding: "Feeding", other: "Something else",
} as const;
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
export const wordOf = (list: Record<string, string>, key: string | null) => (key ? list[key] ?? key : null);
