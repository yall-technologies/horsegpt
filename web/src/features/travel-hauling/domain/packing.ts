// A packing list as typed: one thing on each line. The limits match the database checks.
export const PACKING_MAX = { name: 80, items: 100, item: 160 } as const;

export const readItems = (typed: string) =>
  [...new Set(typed.split("\n").map((s) => s.trim().slice(0, PACKING_MAX.item)).filter(Boolean))].slice(0, PACKING_MAX.items);
