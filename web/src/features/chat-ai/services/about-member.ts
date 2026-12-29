import "server-only";
import { memberRecordsFor } from "@features/uploads-documents/server";
import type { Sb } from "../domain/tool-ctx";
import { planNote, type PlanNow } from "../domain/plan-note";

// What the AI knows about the member asking: their own farms and horses, and what their plan allows.
export async function aboutMember(sb: Sb, userId: string, cite: (label: string, href: string) => number): Promise<string> {
  const [records, plan] = await Promise.all([
    memberRecordsFor(sb, userId, cite).catch(() => null),
    Promise.resolve(sb.rpc("my_plan")).then(({ data }) => planNote((Array.isArray(data) ? data[0] : data) as PlanNow | null), () => null),
  ]);
  return (records ?? "") + (plan ?? "");
}
