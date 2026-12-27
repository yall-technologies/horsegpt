"use server";
import { runSave } from "@features/money/server";
import { isState } from "@core/config/states";
import { cents, day, id as idIn, pick, say, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "@features/admin-support/server";
import { BOXES } from "../config/limits";
import { KIND_KEYS, WHO_KEYS } from "../domain/program";
import { papersIn, questionsIn } from "../domain/program-lines";

const https = (s: string) => s.startsWith("https://");
const KEY = /^[a-z][a-z0-9_]{1,49}$/;
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
/** Admin adds a program or changes one. The reason goes in the audit log. */
export async function programSaveAction(f: FormData): Promise<FormResult> {
  if (!(await isAdminNow())) return say(false, "Only an admin can do that. Sign in again.");
  const id = idIn(f, "id"), kind = pick(f, "kind", KIND_KEYS), who = pick(f, "who", WHO_KEYS), name = words(f, "name", BOXES.name), agency = words(f, "agency", BOXES.name), summary = words(f, "summary", BOXES.summary);
  const link = text(f, "link", BOXES.link), source = text(f, "source_url", BOXES.link), states = list(text(f, "states", BOXES.words).toUpperCase()), reason = text(f, "reason", BOXES.reason), min = await readAuditReasonMin();
  const questions = questionsIn(text(f, "questions", BOXES.list)), papers = papersIn(text(f, "papers", BOXES.list)), max = cents(f, "max"), dueOn = day(f, "due_on"), checked = day(f, "checked_on");
  if (!name || !agency || !summary || !kind || !who) return say(false, "Fill in the name, who runs it and what it pays for.");
  if (!https(link) || !https(source)) return say(false, "Both links start with https.");
  if (!id && !KEY.test(text(f, "program_key", BOXES.key).toLowerCase())) return say(false, "The short key is small letters, numbers and lines under, like tx_hay_grant.");
  const month = whole(f, "due_month"), date = whole(f, "due_day");
  if ((month === null) !== (date === null) || (ticked(f, "after_loss") && month === null)) return say(false, "A yearly date needs both its month and its day. A program for a loss always needs one.");
  if (!states.every(isState)) return say(false, "Write states as two letters with commas between, like TX, OK.");
  if (typeof questions === "number") return say(false, `Question line ${questions} needs a key, the question, yes or no, and why.`);
  if (typeof papers === "number") return say(false, `Paper line ${papers} needs a key and a name.`);
  if (typedButBad(f, "max", max) || typedButBad(f, "due_on", dueOn) || typedButBad(f, "checked_on", checked)) return say(false, "Check the amount and the days.");
  if (reason.length < min) return say(false, `Write a reason of at least ${min} letters. It goes in the audit log.`);
  const row = {
    ...(id ? {} : { program_key: text(f, "program_key", BOXES.key).toLowerCase() }), name, agency, kind, who, states, summary, pays: words(f, "pays", BOXES.words), max_cents: max, link, source_url: source, checked_on: checked, questions, papers,
    due_words: words(f, "due_words", BOXES.words), due_on: dueOn, due_month: month, due_day: date, after_loss: ticked(f, "after_loss"), loss_kinds: list(text(f, "loss_kinds", BOXES.words).toLowerCase()),
    sort_order: whole(f, "sort_order"), active: ticked(f, "active"),
  };
  return runSave("program save", async (sb) => {
    const { error } = await sb.rpc("admin_fund_program", { p_id: id, p: row, p_reason: reason });
    return { error, message: "Saved." };
  });
}
