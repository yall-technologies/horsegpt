export type RosterShare = { animalId: string; feedNotes: string; pickupNotes: string; hauler: string; companion: string };

export function shareRoster(rows: RosterShare[], person: string): RosterShare[] {
  return rows.filter((row) => row.hauler === person || row.companion === person);
}
