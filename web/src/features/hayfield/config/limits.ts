// Text lengths and choice lists the database itself checks (20261226090200). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 120, short: 80, rate: 80, unit: 30, title: 160, note: 1000, long: 2000, map: 12_000 } as const;
export const LIST = { fields: 300, jobs: 300, lots: 300, grazing: 200, waters: 100, logs: 60, shownJobs: 8, forecast: 7 } as const;
export const DAY_LETTERS = 10;
export const FIELD_USE = { both: "Hay and pasture", hay: "Hay", pasture: "Pasture", crop: "Crop" } as const;
export const JOB_KIND = {
  fertilize: "Fertilizer", spray: "Spray", seed: "Seed", mow: "Mow", rake: "Rake", bale: "Bale", drag: "Drag",
  irrigate: "Irrigate", soil_test: "Soil test", fence: "Fence", other: "Other",
} as const;
export const ANIMALS = { horse: "Horses", cattle: "Cattle", sheep: "Sheep", goat: "Goats", mixed: "Mixed" } as const;
export const BALE = { small_square: "Small square", large_square: "Large square", round: "Round", loose: "Loose" } as const;
export const LOT_STATUS = { stored: "Baled and stored", cut: "Cut, drying", standing: "Standing" } as const;
export const GONE = { fed: "Fed", sold: "Sold", other: "Something else" } as const;
export const WATER_KIND = { well: "Well", ditch: "Ditch", pond: "Pond", pivot: "Pivot", hydrant: "Hydrant", other: "Other" } as const;
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
