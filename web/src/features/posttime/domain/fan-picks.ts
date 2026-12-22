export type FanPick = { raceLabel: string; pickLabel: string; points: number; betKind: "none" };

export function assertNoBetting(pick: FanPick): boolean {
  return pick.betKind === "none";
}

export function scorePick(picked: string, winner: string, points: number): number {
  return picked === winner ? points : 0;
}
