import "server-only";
import { memberRecordsFor } from "@features/uploads-documents/server";
import { liveNumbers } from "@core/policy/live";
import type { Sb } from "../domain/tool-ctx";
import { adminLimitNote, planNote, type PlanNow } from "../domain/plan-note";

// What the AI knows about the member asking: their own farms and horses, and what their plan allows.
export async function aboutMember(sb: Sb, me: { userId: string; isAdmin: boolean }, cite: (label: string, href: string) => number): Promise<string> {
  const [records, plan] = await Promise.all([
    memberRecordsFor(sb, me.userId, cite).catch(() => null),
    // Admins skip the plan's daily number; only the safety limit stops them (chat_quota in the database).
    me.isAdmin ? liveNumbers(["chat_daily_safety_limit"] as const).then((n) => adminLimitNote(n.chat_daily_safety_limit), () => null)
      : Promise.resolve(sb.rpc("my_plan")).then(({ data }) => planNote((Array.isArray(data) ? data[0] : data) as PlanNow | null), () => null),
  ]);
  return (records ?? "") + (plan ?? "");
}
