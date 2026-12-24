"use client";
import type { PlanAction } from "../domain/plan-change";

export async function sendPlanChange(a: PlanAction): Promise<string | null> {
  const res = await fetch("/api/billing/plan-change", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
  if (res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  return json.error ?? "Your plan could not be changed.";
}
