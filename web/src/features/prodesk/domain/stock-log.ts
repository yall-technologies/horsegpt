// The words of the stock and drug log.
export const WHYS = [{ code: "got", name: "Took in" }, { code: "used", name: "Used" }, { code: "sold", name: "Sold" }, { code: "wasted", name: "Wasted" }, { code: "counted", name: "Recount: what is there now" }] as const;
export const whyName = (code: string): string => (code === "counted" ? "Recount" : WHYS.find((w) => w.code === code)?.name ?? code);

/** A count, to the three places the log keeps. */
const PLACES = 3;
export const amountWords = (n: number): string => Number(n).toLocaleString("en-US", { maximumFractionDigits: PLACES });

/** What a line did to the count. A recount that found just what the log says changed nothing, and still counts as looked at. */
export function moveWords(why: string, qty: number, left: number, unit: string): string {
  const did = Number(qty) === 0 ? "matched" : `${Number(qty) > 0 ? "added" : "took off"} ${amountWords(Math.abs(Number(qty)))} ${unit}`;
  return `${whyName(why)}: ${did}. ${amountWords(left)} left.`;
}
