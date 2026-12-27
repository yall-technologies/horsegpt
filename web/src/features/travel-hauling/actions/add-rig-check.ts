"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { longDate } from "@/lib/care-dates";
import { addRigCheck, rigs } from "../data/rigs";
import { dayOrNull, numberIn, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, RIG_CHECKS } from "../domain/words";
import { addRigDue } from "../server/rig-calendar";
import { checkName } from "../domain/rig-words";
import { refresh } from "../server/rigs-shared";

const LABEL_MAX = 120;
const NOTES_MAX = 500;
const ODOMETER_MAX = 5_000_000;
export async function addRigCheckAction(_: FormResult, f: FormData): Promise<FormResult> {
  const rig = (await rigs()).rows.find((x) => x.id === uuidOrNull(f, "rig"));
  if (!rig) return { ok: false, message: "That isn't there any more." };
  const kind = text(f, "kind");
  const label = textOrNull(f, "label", LABEL_MAX);
  if (!isKey(RIG_CHECKS, kind)) return { ok: false, message: "Pick what you checked." };
  if (kind === "other" && !label) return { ok: false, message: "Say what it is, for something else." };
  const done_on = dayOrNull(f, "done_on"), due_on = dayOrNull(f, "due_on");
  if (!done_on && !due_on) return { ok: false, message: "Put in the day it was done, or the day it's due." };
  const odometer = numberIn(f, "odometer", 0, ODOMETER_MAX);
  if (odometer === "bad") return { ok: false, message: "The odometer should be a whole number of miles." };
  const r = await addRigCheck(rig.id, { kind, label, done_on, due_on, odometer, notes: textOrNull(f, "notes", NOTES_MAX) });
  if (!r.ok) return { ok: false, message: r.error };
  refresh();
  const what = checkName({ kind, label });
  if (!due_on || f.get("calendar") === null) return { ok: true, message: `Added ${what}.`, id: r.id };
  const c = await addRigDue({ rigId: rig.id, checkId: r.id, title: `${rig.name}: ${what} due`, dueOn: due_on, tz: await getTz() });
  revalidatePath("/calendar");
  return { ok: true, id: r.id, message: c.ok ? `Added ${what}. It's on your calendar for ${longDate(due_on)}.` : `Added ${what}, but it didn't go on your calendar. Add it from the calendar page.` };
}
