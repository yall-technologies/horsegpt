// A country phone sign-up can text. The list itself is data (horsegpt.phone_countries, edited on the admin panel).
const BARE_10 = 10;
export type Country = { code: string; name: string; dial: string; national: [number, number] };

// The one locked default: the database refuses to turn the United States off, so it is always offered.
export const US: Country = { code: "US", name: "United States", dial: "1", national: [BARE_10, BARE_10] };
