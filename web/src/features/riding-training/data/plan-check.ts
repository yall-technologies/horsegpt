import "server-only";
import { db } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { ID_CHARS } from "../config/limits";
import { itemDate } from "../domain/plan-progress";
import { str } from "./action-shared";
import { listCheckIns } from "./checkins";
import { getPlan } from "./plans";

const NUMBER_CHARS = 3;

/** Which planned session a form means: my own plan, a real week and item, and a day that has come. */
export async function readCheck(f: FormData) {
  const [plan, { userId }, today] = await Promise.all([getPlan(str(f, "id", ID_CHARS)), db(), getTz().then(todayIn)]);
  if (!plan || plan.user_id !== userId) return { ok: false as const, message: "That plan wasn't found." };
  const week = Number(str(f, "week", NUMBER_CHARS)), item = Number(str(f, "item", NUMBER_CHARS));
  const it = plan.items[item];
  if (!it || !Number.isInteger(week) || week < 1 || week > plan.weeks) return { ok: false as const, message: "That exercise isn't in the plan any more." };
  const date = itemDate(plan.starts_on, week, it.day);
  if (date > today) return { ok: false as const, message: "That day hasn't come yet." };
  const checks = await listCheckIns(plan.id);
  if (checks.failed) return { ok: false as const, message: "Your check-ins didn't load. Nothing was saved: try again." };
  return { ok: true as const, plan, week, item, it, date, before: checks.rows.find((c) => c.week === week && c.item === item) };
}
