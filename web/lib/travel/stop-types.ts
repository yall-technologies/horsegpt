export const STOP_TYPES = [
  ["overnight", "Overnight horse stay"], ["pullover", "Pull-over or rest stop"], ["arena", "Arena"], ["vet", "Vet"],
  ["feed", "Feed store"], ["fuel", "Fuel with trailer room"],
] as const;
export type StopType = (typeof STOP_TYPES)[number][0];
export const isStopType = (v: unknown): v is StopType => STOP_TYPES.some(([k]) => k === v);
export const stopTypeLabel = (t: StopType) => STOP_TYPES.find(([k]) => k === t)?.[1] ?? "Stop";
