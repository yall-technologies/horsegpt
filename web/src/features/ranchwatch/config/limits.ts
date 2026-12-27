// Text lengths and choice lists the database itself checks (20261226090400). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 120, unit: 20, supplier: 160, phone: 40, note: 1000, reading: 300, handled: 500, title: 200 } as const;
export const LIST = { devices: 300, alerts: 100, handled: 30, land: 300, cameras: 100 } as const;
export const QUIET_MOST = 8760; // hours in a year
/** What each kind is, how it is read (a number, open or shut, on or off, or only seen), and the unit most people use. */
export const KIND = {
  water_tank: { label: "Water tank or trough", by: "number", unit: "gallons" },
  fence: { label: "Electric fence", by: "number", unit: "volts" },
  gate: { label: "Gate", by: "gate", unit: "" },
  fuel_tank: { label: "Fuel tank", by: "number", unit: "gallons" },
  generator: { label: "Generator", by: "power", unit: "" },
  solar: { label: "Solar power", by: "power", unit: "" },
  battery: { label: "Battery", by: "number", unit: "%" },
  freezer: { label: "Freezer or fridge", by: "number", unit: "°F" },
  weather_station: { label: "Weather station", by: "number", unit: "°F" },
  trail_camera: { label: "Trail camera", by: "seen", unit: "" },
  other: { label: "Something else", by: "number", unit: "" },
} as const;
export type KindKey = keyof typeof KIND;
export const KINDS = Object.keys(KIND) as KindKey[];
export const kindOf = (k: string | null | undefined): KindKey => KINDS.find((x) => x === k) ?? "other";
export const HOLDS: readonly KindKey[] = ["water_tank", "fuel_tank"];
export const SUPPLIED: readonly KindKey[] = ["fuel_tank", "generator", "water_tank"];
export const STATE = { open: "Left open", shut: "Closed up", on: "Turned on", off: "Turned off" } as const;
export type StateKey = keyof typeof STATE;
export const STATES: Record<string, readonly StateKey[]> = { gate: ["shut", "open"], power: ["on", "off"], seen: ["on", "off"] };
/** A trail camera is only seen working or not. */
export const SEEN = { on: "Working", off: "Not working" } as const;
