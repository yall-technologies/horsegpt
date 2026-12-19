import "server-only";
import { call } from "./call";

// Safety signals (BarnLine BL-34): block and report together (Trust and Safety's report goes in the same step), the
// yes/no location flag from the request's country (the code itself is never kept), my location notice choice, and a
// time-in-Messages tick for parent insights (kept only for members with a linked parent).
type In = { user?: string; reason?: string; note?: string | null; country?: string; on?: boolean; kind?: string; seconds?: number };

export function safetyTool(tool: "block_report" | "country" | "notice" | "time", i: In) {
  switch (tool) {
    case "block_report": return call<string>("dm_block_and_report", { p_user: i.user, p_reason: i.reason, p_note: i.note ?? null });
    case "country": return call<null>("dm_country_hint", { p_country: i.country });
    case "notice": return call<null>("dm_location_notice_set", { p_on: Boolean(i.on) });
    default: return call<null>("dm_time_add", { p_kind: i.kind, p_seconds: i.seconds });
  }
}
