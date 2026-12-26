// Finding an entry at the office desk. No imports: tests load it.
export type Findable = { rider_name: string | null; horse_name: string | null; back_number: string | null; code: string; class_id: string; status: string };
export type Find = { q: string; classId: string; status: string };

/** Rider, horse, back number or entry code; then the class and the status, when picked. */
export function findEntries<T extends Findable>(rows: T[], find: Find): T[] {
  const words = find.q.trim().toLowerCase();
  return rows.filter((e) =>
    (!find.classId || e.class_id === find.classId) && (!find.status || e.status === find.status) &&
    (!words || [e.rider_name, e.horse_name, e.back_number, e.code].some((v) => (v ?? "").toLowerCase().includes(words))));
}

/** A settings list written with semicolons between items. */
export const listFromSetting = (text: string) => text.split(";").map((s) => s.trim()).filter(Boolean);
