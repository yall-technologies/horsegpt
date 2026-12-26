import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Desk } from "../domain/types";

/** How this page's office is set up. No rows and state ok means it was never set up. */
export const proDesk = cache(async (page: string) => {
  const { sb } = await db();
  return loadRows<Desk>(sb.from("pro_desks").select("trade,license_no,home_place,visit_minutes,cycle_days").eq("page_id", page));
});
