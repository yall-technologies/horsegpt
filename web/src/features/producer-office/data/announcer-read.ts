import "server-only";
import { readRows } from "./call";

export type AnnounceRow = {
  entry_id: string; draw_position: number; back_number: string | null; rider_name: string | null; rider_from: string | null; horse_name: string | null;
  sire: string | null; dam: string | null; best_seconds: number | string | null; best_at: string | null; starts: number; last_line: string | null; drag_before: boolean; notes: string | null;
};
export const announcerList = (classId: string) => readRows<AnnounceRow>("announcer_list", { p_class: classId });
