import { z } from "zod";

// "LIEBLONG, BRAD" -> "Brad Lieblong"; "CLAY PECK" -> "Clay Peck".
export function personName(s: string): string {
  const flipped = /,/.test(s) ? s.split(",").map((x) => x.trim()).reverse().join(" ") : s;
  return flipped.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\s+/g, " ").trim();
}
