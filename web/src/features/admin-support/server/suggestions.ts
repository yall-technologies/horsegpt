import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { BOARD_MAX, type BoardRow } from "../domain/suggestion-board";

export async function suggestionBoard(mineOnly = false) {
  const sb = await supabaseServer();
  return loadRows<BoardRow>(sb.rpc("suggestion_board", { p_status: null, p_area: null, p_mine: mineOnly, p_limit: BOARD_MAX }));
}
