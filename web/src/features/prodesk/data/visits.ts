import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Visit } from "../domain/types";

export async function oneVisit(id: string): Promise<(Visit & { page_id: string }) | null> {
  const { sb } = await db();
  return (await loadRows<Visit & { page_id: string }>(sb.from("pro_visits").select("*").eq("id", id).limit(1))).rows[0] ?? null;
}

export async function horseVisits(horse: string) {
  const { sb } = await db();
  return loadRows<Visit>(sb.from("pro_visits").select("*").eq("pro_horse_id", horse).order("visited_on", { ascending: false }));
}
