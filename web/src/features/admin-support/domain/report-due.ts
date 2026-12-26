const HOUR_MS = 3_600_000;

/** When a report should be decided by, and whether that has passed. */
export function reportDue(createdAt: string, hours: number, now = Date.now()): { at: string; late: boolean } {
  const due = Date.parse(createdAt) + hours * HOUR_MS;
  return { at: new Date(due).toISOString(), late: due < now };
}
