import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

// Server timers call with Authorization: Bearer <CRON_SECRET>. Compared in constant time.
const digest = (s: string) => createHash("sha256").update(s).digest();
export function cronAllowed(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
