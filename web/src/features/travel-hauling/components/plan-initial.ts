// What the trip form starts with: blank for a new trip, filled for a copy, an event or an edit.
export type PlanInitial = {
  tripId?: string; eventId?: string; copyId?: string; title?: string; leaveOn?: string; returnOn?: string | null; leaveTime?: string | null;
  fromState?: string | null; toStates?: string[]; destination?: string | null; horseIds?: string[]; trailerId?: string | null; notes?: string | null;
  purpose?: string | null; transport?: string; fromPlace?: string | null; truckId?: string | null; miles?: number | null; fuelMpg?: number | null; fuelPriceCents?: number | null;
};
export type Choice = { id: string; name: string };
