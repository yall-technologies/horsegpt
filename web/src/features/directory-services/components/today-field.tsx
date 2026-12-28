"use client";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { TextField } from "./fields";

const LIKE_THE_BOX = "sv-SE"; // writes a day as 2026-12-31, the way a date box wants it
/** A day box that starts on today where this person is, not where the server is. */
export function TodayField({ label, name, day }: { label: string; name: string; day?: string }) {
  const here = useBrowserValue(() => new Date().toLocaleDateString(LIKE_THE_BOX), "");
  return <TextField key={here} label={label} name={name} type="date" required defaultValue={day ?? here} />;
}
