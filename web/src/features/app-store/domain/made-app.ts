import type { Block, MadeHead } from "./blocks";
import type { AppTone } from "./types";

/** What horsegpt.mini_app_open answers: the version this member runs, and for its maker, how the next one stands. */
export type MadeApp = Omit<MadeHead, "can_copy"> & {
  id: string; state: "private" | "live" | "paused"; mine: boolean; maker: string | null; can_copy: boolean; tone: AppTone;
  version: number; version_state: string; live_version: number | null; prior_version: number | null; review_note: string | null;
  blocks: Block[]; what_changed: string | null; updated_at: string;
  open_version: { version: number; state: "draft" | "in_review" | "sent_back"; note: string | null } | null;
};
export type MadeData = { id: string; name: string; state: "open" | "closed"; entries: number; last_at: string };
export type ManageStep = "pause" | "resume" | "go_back" | "delete";
