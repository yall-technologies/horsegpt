export class SettingMissing extends Error {}
export type Live = Map<string, number | string>;
const CLEARED = "";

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
