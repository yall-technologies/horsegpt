import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { House } from "./load-house";
import { COLS, type Allowance, type Chore } from "./rows";

/** Chores still to do or waiting for a yes, and the allowance lines the database lets this member see. */
export async function loadChores(h: House) {
  const { sb } = await db();
  const [chores, allowance] = await Promise.all([
    loadRows<Chore>(sb.from("homestead_chores").select(COLS.chore).eq("place_id", h.here.id).is("closed_at", null).order("due_on").limit(LIST.chores)),
    loadRows<Allowance>(sb.from("homestead_allowance").select(COLS.allowance).eq("place_id", h.here.id).order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.allowance)),
  ]);
  return { chores: chores.rows, allowance: allowance.rows, failed: chores.state === "error" || allowance.state === "error" };
}
