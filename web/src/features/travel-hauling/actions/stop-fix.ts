"use server";
import { sendStopFix } from "../data/stop-extras";
import { no, text, uuidOrNull, type FormResult } from "../domain/form";
import { FIX_FIELDS, isKey } from "../domain/words";
import { GONE } from "../server/stops-shared";

const FIX_MAX = 1000;
export async function stopFixAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), field = text(f, "field"), value = field === "closed" ? "yes" : text(f, "value", FIX_MAX);
  if (!stop) return no(GONE);
  if (!isKey(FIX_FIELDS, field)) return no("Pick what needs fixing.");
  if (!value) return no("Type what it should say.");
  const r = await sendStopFix(stop, field, value);
  return r.ok ? { ok: true, message: "Thanks. A reviewer will check it." } : no(r.error);
}
