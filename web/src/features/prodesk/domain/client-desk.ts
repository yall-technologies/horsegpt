export type ProRole = "vet" | "farrier" | "trainer" | "hauler";

export type ClientRow = { clientUuid: string; roleKind: ProRole; claimed: boolean };

export function clientsForRole(rows: readonly ClientRow[], role: ProRole): ClientRow[] {
  return rows.filter((row) => row.roleKind === role);
}

export function unclaimedCount(rows: readonly ClientRow[]): number {
  return rows.filter((row) => !row.claimed).length;
}
