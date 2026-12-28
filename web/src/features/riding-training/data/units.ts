import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import type { Units } from "../domain/ride-core";

// ---- units (the member's setting) -------------------------------------------------
export const getUnits = cache(async (): Promise<Units> => {
  const { sb, userId } = await db();
  if (!userId) return "us";
  const { data } = await sb.rpc("settings_get");
  const u = (Array.isArray(data) ? data[0] : data) as { units?: string } | null;
  return u?.units === "metric" ? "metric" : "us";
});
