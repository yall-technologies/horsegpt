import { longDate } from "./long-date.ts";

// A paper or ad that prints only the year ("2019 BAY AQHA STALLION") shows "2019", never a made-up "January 1, 2019".
export function foaledText(raw: string | null | undefined, iso: string | null): string {
  const y = /^\s*(\d{4})\s*$/.exec(raw ?? "");
  return y?.[1] ?? longDate(iso);
}
