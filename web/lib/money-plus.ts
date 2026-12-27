// Month steps and "up 12%" words for money screens. Pure.

export const addMonths = (ym: string, n: number) => {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

/** Percent change words: "up 12%", "down 5%", "same", or "nothing to compare" when the earlier month was zero. */
export function changeWords(now: number, before: number): string {
  if (before === 0) return now === 0 ? "nothing either month" : "nothing to compare";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "same" : p > 0 ? `up ${p}%` : `down ${-p}%`;
}
