export class SettingMissing extends Error {}
export type Live = Map<string, number | string>;
const CLEARED = "";
const ADDRESS_ROOM = 4000; // the database's web server refuses an address over about 8,000 characters

/** The setting names in groups that each fit in one web address, however many settings there are. */
export function namesInGroups(names: readonly string[]): string[][] {
  const groups: string[][] = [];
  let room = 0;
  for (const name of names) {
    const size = encodeURIComponent(`${name},`).length;
    if (!groups.length || size > room) { groups.push([]); room = ADDRESS_ROOM; }
    groups.at(-1)!.push(name);
    room -= size;
  }
  return groups;
}

/** The rows as they are in the database. A setting Admin cleared is empty text; a missing row stays missing. */
export function liveValues(rows: readonly { key: string; value: unknown }[]): Live {
  const values: Live = new Map();
  for (const { key, value } of rows) if (value === null || typeof value === "number" || typeof value === "string") values.set(key, value ?? CLEARED);
  return values;
}

export function textIn(values: Live, key: string): string {
  const v = values.get(key);
  if (typeof v !== "string") throw new SettingMissing(`setting ${key} is missing`);
  return v;
}
