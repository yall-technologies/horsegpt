import { OFFICE_LIMITS } from "../config/office-limits.ts";

export type DrawRider = { riderId: string; horseCount: number };

export type DrawSlot = { riderId: string; runSlot: number; gapRuns: number };

export function spacedDraw(riders: readonly DrawRider[], gapRuns: number = OFFICE_LIMITS.drawGapRuns): DrawSlot[] {
  const slots: DrawSlot[] = [];
  const nextFree = new Map<string, number>();
  let cursor = 1;
  const remaining = riders.map((r) => ({ ...r }));
  while (remaining.some((r) => r.horseCount > 0)) {
    const pick = remaining.find((r) => r.horseCount > 0 && (nextFree.get(r.riderId) ?? 1) <= cursor);
    if (!pick) {
      cursor += 1;
      continue;
    }
    slots.push({ riderId: pick.riderId, runSlot: cursor, gapRuns });
    pick.horseCount -= 1;
    nextFree.set(pick.riderId, cursor + gapRuns);
    cursor += 1;
  }
  return slots;
}

export function drawHonorsGap(slots: readonly DrawSlot[], gapRuns: number): boolean {
  const last = new Map<string, number>();
  for (const slot of slots) {
    const prev = last.get(slot.riderId);
    if (prev !== undefined && slot.runSlot - prev < gapRuns) return false;
    last.set(slot.riderId, slot.runSlot);
  }
  return true;
}
