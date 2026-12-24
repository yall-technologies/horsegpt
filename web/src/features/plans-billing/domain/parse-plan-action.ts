import type { PlanAction } from "./plan-change";

/** Checks what the Plans page sent. The database checks the reason and the break length again. */
export function parsePlanAction(body: unknown): PlanAction | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.action === "keep" || b.action === "end_break") return { action: b.action };
  if (b.action === "break") return Number.isInteger(b.months) && Number(b.months) > 0 ? { action: "break", months: Number(b.months) } : null;
  if (b.action !== "cancel") return null;
  return { action: "cancel", reason: typeof b.reason === "string" && b.reason ? b.reason : null, comment: typeof b.comment === "string" ? b.comment : "" };
}
