// A trip is kept as an expense: the miles and the rate are written in its notes and read back from there.
export type Trip = { miles: number; rateCents: number; route: string };

/** Cents for a trip, rounded to the cent. */
export const mileageCents = (miles: number, rateCents: number) => Math.round(miles * rateCents);
export const mileageNotes = (t: Trip) => `Mileage: ${t.miles} mi at ${t.rateCents} cents a mile${t.route ? `: ${t.route}` : ""}`;
export function parseMileage(notes: string | null): Trip | null {
  const m = /^Mileage: ([\d.]+) mi at ([\d.]+) cents a mile(?:: ([\s\S]*))?/.exec(notes ?? "");
  return m ? { miles: Number(m[1]), rateCents: Number(m[2]), route: m[3] ?? "" } : null;
}
