"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideList, saveOwnEntry } from "../data/lists";
import { ID_CHARS, MAX_ITEM_MINUTES, TITLE_CHARS } from "../config/limits";
import { exerciseGroups, videoHref } from "../domain/exercises";
import { listKey } from "../domain/ride-lists";

const HOW_CHARS = 1000;
const VIDEO_CHARS = 300;
const NAME_CHARS = 80;

export async function exerciseSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const name = str(f, "name", TITLE_CHARS);
    if (!name) return { ok: false, message: "Give the exercise a name." };
    if (name.length > NAME_CHARS) return { ok: false, message: `Keep the name to ${NAME_CHARS} letters.` };
    const [all, groups] = await Promise.all([rideList("exercise"), rideList("workout_group")]);
    if (all.failed || groups.failed) return { ok: false, message: NO_SIGNAL };
    if (all.rows.some((e) => e.builtIn && (e.key === listKey(name) || e.label.toLowerCase() === name.toLowerCase()))) return { ok: false, message: "There's already a built-in exercise with that name." };
    const group = str(f, "group", ID_CHARS);
    if (!exerciseGroups(groups.rows, all.rows).some((g) => g.key === group)) return { ok: false, message: "Pick a group." };
    const minutes = Number(str(f, "minutes", ID_CHARS) || "0");
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_ITEM_MINUTES) return { ok: false, message: `Minutes go from 0 to ${MAX_ITEM_MINUTES}.` };
    const link = str(f, "video", VIDEO_CHARS);
    const video = videoHref(link);
    if (link && !video) return { ok: false, message: "A lesson link starts with https://" };
    const saved = await saveOwnEntry("exercise", name, { group, minutes, how: str(f, "how", HOW_CHARS), ...(video && { video }) }, str(f, "share", 2) === "on");
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/exercises");
    return { ok: true, message: `${name} is in your exercises.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
