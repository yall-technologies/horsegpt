export class SettingMissing extends Error {}
export type Live = Map<string, unknown>;
const CLEARED = "";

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
