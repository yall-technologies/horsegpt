// Text lengths and choice lists the database itself checks (20261226090100). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 120, line: 160, short: 80, address: 200, contact: 300, url: 500, note: 1000, long: 2000, terms: 4000, map: 12_000, caption: 200 } as const;
export const LIST = { parcels: 300, leases: 100, rents: 200, dates: 200, values: 200, photos: 60, soon: 40, fields: 100, nextRents: 2 } as const;
export const PHOTO_CORNERS = 4;
export const LAND_USE = { mixed: "Mixed", pasture: "Pasture", hay: "Hay", crop: "Crop", timber: "Timber", homesite: "Homesite", arena: "Arena" } as const;
export const SIDE = { out: "I rent it out", in: "I rent it from someone" } as const;
export const LEASE_USE = { grazing: "Grazing", hay: "Hay", hunting: "Hunting", crop: "Crops", arena: "Arena", house: "House", other: "Something else" } as const;
export const RENT_EVERY = { year: "Every year", quarter: "Every three months", month: "Every month", once: "One time" } as const;
export const RENT_BASIS = { flat: "For the whole place", acre: "For each acre", head: "For each head" } as const;
export const PAID_HOW = { check: "Check", cash: "Cash", transfer: "Bank transfer", card: "Card", trade: "Trade", other: "Something else" } as const;
export const DATE_KIND = { property_tax: "Property tax", ag_exemption: "Farm tax exemption", assessment: "Tax value notice", insurance: "Insurance", permit: "Permit", other: "Something else" } as const;
export const VALUE_KIND = { sale_nearby: "A sale nearby", assessed: "The tax value", appraisal: "An appraisal", mine: "My own number" } as const;
export const PHOTO_KIND = { drone: "Drone photo", satellite: "Satellite photo", ground: "Photo from the ground", document: "Paper" } as const;
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
export const wordOf = (list: Record<string, string>, key: string | null) => (key ? list[key] ?? key : null);
