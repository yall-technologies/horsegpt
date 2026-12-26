import { choicesOf } from "@core/desk/choices";

/** The work one trade picks from, out of "trade: item, item; trade: item". */
export function workFor(setting: string, trade: string, already: readonly string[] = []): string[] {
  const items = choicesOf(setting).find((c) => c.code === trade)?.name.split(",").map((w) => w.trim()).filter(Boolean) ?? [];
  return [...new Set([...items, ...already])];
}
