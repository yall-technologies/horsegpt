import "server-only";
import type { ToolSet } from "@core/ai/sdk-types";
import { AGENT_ACTIONS } from "../config/agent-actions";

// HorseGPT's own listings: when one of these finds nothing, that is the answer, and no other page would know better.
const OWN_LISTINGS = ["search_member_pages", "search_marketplace", "find_show", "find_events", "my_horses", "my_draw", "open_shifts"];
const SHOW_A_BUTTON = ["open_feature", "quick_log", "prepare_entry", "prepare_nomination"];

/** What the answer may take for granted about its lookups: whose "nothing found" counts, and which only read. */
export function lookupKinds(tools: ToolSet) {
  const notReading = new Set([...SHOW_A_BUTTON, ...Object.keys(AGENT_ACTIONS)]);
  return { ownListings: OWN_LISTINGS, onlyRead: Object.keys(tools).filter((name) => !notReading.has(name)) };
}
