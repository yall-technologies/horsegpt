"use client";
import { RecordPicker, type PickRow } from "@core/ui";

export function AppsPicker({ rows }: { rows: PickRow[] }) {
  return <RecordPicker rows={rows} onPick={() => undefined} />;
}
