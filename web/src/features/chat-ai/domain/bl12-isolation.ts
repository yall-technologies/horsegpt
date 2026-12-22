import { BL12_BLOCKED } from "./lane5-limits.ts";

export function bl12Allows(table: string, incognito: boolean): boolean {
  if (BL12_BLOCKED.some((part) => table.includes(part))) return false;
  if (incognito && table.includes("chat_messages")) return false;
  return true;
}

export function stopAiDegrades(stopAi: boolean): { ai: boolean; screens: true } {
  return { ai: !stopAi, screens: true };
}
