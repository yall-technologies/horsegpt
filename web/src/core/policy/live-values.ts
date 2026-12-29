export class SettingMissing extends Error {}
export type Live = Map<string, unknown>;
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
  for (const { key, value } of rows) values.set(key, value ?? CLEARED);
  return values;
}

export function textIn(values: Live, key: string): string {
  const v = values.get(key);
  if (typeof v !== "string") throw new SettingMissing(`setting ${key} is missing`);
  return v;
}

export function switchIn(values: Live, key: string): boolean {
  const v = values.get(key);
  if (typeof v !== "boolean") throw new SettingMissing(`setting ${key} is missing`);
  return v;
}

// A read by name puts every name in the web address, and the database's front door turns away an address over
// about 8,000 letters ("URI too long"). Names are asked for in groups that stay well under that.
export const LETTERS_PER_READ = 4_000;
const COMMA_LETTERS = "%2C".length;

/** The names, split so that each group fits in one web address. No name is dropped or asked for twice. */
export function readGroups(names: readonly string[], longest: number = LETTERS_PER_READ): string[][] {
  const groups: string[][] = [];
  let group: string[] = [];
  let left = 0;
  for (const name of names) {
    const letters = encodeURIComponent(name).length + COMMA_LETTERS;
    if (groups.length === 0 || letters > left) {
      group = [];
      groups.push(group);
      left = longest;
    }
    group.push(name);
    left -= letters;
  }
  return groups;
}
