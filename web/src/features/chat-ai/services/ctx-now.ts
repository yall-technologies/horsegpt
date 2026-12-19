import "server-only";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import type { Ctx } from "../config/agent-actions";

export async function ctxNow(): Promise<Ctx> {
  const tz = await getTz();
  return { tz, today: todayIn(tz) };
}
