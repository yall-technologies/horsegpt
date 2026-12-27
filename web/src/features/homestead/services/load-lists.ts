import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { choices } from "@core/forms/show";
import { liveText } from "@core/policy/live";
import { LIST } from "../config/limits";
import type { House } from "./load-house";
import { COLS, type HomeList, type Item } from "./rows";

/** The household's lists still in use, with what is on them. */
export async function loadLists(h: House) {
  const [{ sb }, aisles] = await Promise.all([db(), liveText("homestead_aisles")]);
  const lists = await loadRows<HomeList>(sb.from("homestead_lists").select(COLS.list).eq("place_id", h.here.id).is("closed_at", null).order("created_at", { ascending: false }).limit(LIST.lists));
  const ids = lists.rows.map((l) => l.id);
  const items = ids.length ? await loadRows<Item>(sb.from("homestead_items").select(COLS.item).in("list_id", ids).order("created_at").limit(LIST.items)) : { rows: [], state: "ok" as const };
  return { lists: lists.rows, items: items.rows, aisles: choices(aisles), failed: lists.state === "error" || items.state === "error" };
}
