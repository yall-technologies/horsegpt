"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text, whole } from "../domain/form-parts";
import { savePage } from "../data/save-page";

/** A goal only the business sees, and answers it can send with one tap. */
export const saveGoal: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await savePage(page, { goal: text(f, "goal"), goal_count: whole(f, "goal_count") }), "Saved. Only you can see it.");
};
