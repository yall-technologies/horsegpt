import { z } from "zod";

export function titleCase(s: string) {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Fut|Ft)\b/g, "Futurity").replace(/\bBr\b/g, "Barrel");
}
