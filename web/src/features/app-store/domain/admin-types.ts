import type { Block } from "./blocks";
import type { AppTone } from "./types";

/** One row of horsegpt.admin_app_list(). */
export type AdminAppRow = {
  app_key: string; name: string; tagline: string; description: string; category: string; icon: string; tone: AppTone; home_path: string; sort_order: number;
  in_store: boolean; pinnable: boolean; always_on: boolean; audience: "members" | "admins"; default_pin: number | null;
  approval: "placeholder" | "semi_approved" | "approved"; switch_key: string | null; enabled: boolean; rollout_pct: number; some_only: boolean; pinned_by: number; opened_30d: number;
};
/** One row of horsegpt.admin_mini_apps("waiting" | "live"). */
export type AdminMadeRow = {
  id: string; version_id: string; version_no: number; name: string; tagline: string; description: string; category: string; icon: string; tone: AppTone;
  blocks: Block[]; what_changed: string | null; state: string; app_state: "private" | "live" | "paused"; rollout_pct: number;
  live_version: number | null; prior_version: number | null; maker: string | null; sent_at: string | null; used_by: number;
  /** Stands for the exact words and parts in this row. It goes back with the decision. */
  mark: string;
  /** The person looking made this app, and somebody else on staff can check it. */
  needs_other: boolean;
};
/** One row of horsegpt.admin_app_reports(). */
export type AdminAppReport = {
  id: string; kind: "review" | "mini_app"; about: string; words: string | null; stars: number | null; reason: string; note: string | null; created_at: string;
  /** It is about something the person looking made or wrote, and somebody else on staff can settle it. */
  needs_other: boolean;
};
