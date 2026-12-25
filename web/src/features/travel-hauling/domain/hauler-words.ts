import type { HaulerFacts } from "./hauler-record";

const CENTS = 100;
const usd = (c: number) => `$${Math.round(c / CENTS).toLocaleString("en-US")}`;
export type HaulerLine = { tone: "ok" | "warn"; text: string };

/** The three lines shown for a checked hauler. They report the federal record; they never say a hauler is safe. */
export function haulerWords(f: HaulerFacts): HaulerLine[] {
  const enough = f.insuredCents > 0 && f.insuredCents >= f.requiredCents;
  return [
    f.companyActive ? { tone: "ok", text: "USDOT number active" } : { tone: "warn", text: "USDOT number not active" },
    f.forHire ? { tone: "ok", text: "Allowed to haul for hire" } : { tone: "warn", text: "No for-hire permission on file" },
    enough ? { tone: "ok", text: `${usd(f.insuredCents)} liability insurance on file` }
      : { tone: "warn", text: f.insuredCents > 0 ? `Only ${usd(f.insuredCents)} liability insurance on file` : "No liability insurance on file" },
  ];
}
