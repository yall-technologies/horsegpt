"use server";
import { NO_TIME_CODES, parseTime } from "@/lib/producer-core";
import { TEXT, cents, id, num, said, text, LOST, type OfficeResult } from "../domain/form";
import { resultChanges } from "../domain/sheet-fix";
import { change } from "../data/call";
import { after } from "../services/after";

export async function correctResult(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const result = id(f, "result");
  if (!result) return said(false, LOST);
  const timeText = text(f, "time", TEXT.time);
  const seconds = timeText ? parseTime(timeText) : null;
  if (timeText && seconds === null) return said(false, "Type the time like 15.234.");
  const code = text(f, "code", TEXT.code) || null;
  if (code && !NO_TIME_CODES.includes(code)) return said(false, "Pick a no-time reason from the list.");
  if (code && timeText) return said(false, "Give a time or a no-time reason, not both.");
  const place = num(f, "place");
  if (text(f, "place") && (place === null || !Number.isInteger(place) || place < 1)) return said(false, "Type the place as a number, like 2.");
  const money = cents(f, "money");
  if (text(f, "money") && (money === null || money < 0)) return said(false, "Type the money in dollars, like 125 or 125.50.");
  const changes = resultChanges({ time: seconds === null ? null : { seconds, text: timeText }, code, place, moneyCents: money, rider: text(f, "rider"), sameRider: text(f, "who") !== "other", horse: text(f, "horse") });
  if (!Object.keys(changes).length) return said(false, "Change at least one box first.");
  return after(await change("result_correct", { p_result: result, p_changes: changes }),
    "The result is fixed. The old one is kept as history.", id(f, "event"), "/producer/sheets");
}
