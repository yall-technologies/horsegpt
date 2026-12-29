"use server";
import type { SummaryLine } from "../domain/summary-check";
import { writeSummary } from "../services/write-summary";
import { todayOn } from "../data/today-on";

export async function writeSummaryAction(): Promise<SummaryLine[] | null> {
  if (!(await todayOn())) return null;
  return writeSummary().catch((e: unknown) => { console.error("[today] summary:", e instanceof Error ? e.message : e); return null; });
}
