import { SHOWDAY_LIMITS } from "../config/showday-limits.ts";

export type CartHorse = {
  horseUuid: string;
  classLabel: string;
  sidepot: string | null;
  stallLabel: string | null;
  rvSpot: string | null;
};

export type CartPaper = { kind: "coggins" | "waiver"; certUuid: string | null; status: "attached" | "missing" };

export function attachPapers(cogginsUuid: string | null, waiverUuid: string | null): CartPaper[] {
  return [
    { kind: "coggins", certUuid: cogginsUuid, status: cogginsUuid ? "attached" : "missing" },
    { kind: "waiver", certUuid: waiverUuid, status: waiverUuid ? "attached" : "missing" },
  ];
}

export function cartReplay(seen: ReadonlySet<string>, key: string): "fresh" | "replay" {
  if (!key) return "fresh";
  return seen.has(key) ? "replay" : "fresh";
}

export function packetQr(entryId: string): string {
  return `${SHOWDAY_LIMITS.packetQrPrefix}${entryId}`;
}

export function multiHorseCart(horses: readonly CartHorse[]): { count: number; sidepots: number; stalls: number; rv: number } {
  return {
    count: horses.length,
    sidepots: horses.filter((h) => h.sidepot).length,
    stalls: horses.filter((h) => h.stallLabel).length,
    rv: horses.filter((h) => h.rvSpot).length,
  };
}
