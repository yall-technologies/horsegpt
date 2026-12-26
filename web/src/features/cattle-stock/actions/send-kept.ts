"use server";
import { db } from "@core/data/db";
import type { FormResult } from "../domain/form";
import { formOf, type Answer, type KeepKind } from "../domain/outbox";
import { logCareAction } from "./log-care";
import { logCheckAction } from "./log-check";
import { logNoteAction } from "./log-note";
import { logUseAction } from "./log-use";
import { logWeightAction } from "./log-weight";

const ACTIONS: Record<KeepKind, (prev: FormResult, f: FormData) => Promise<FormResult>> = { use: logUseAction, care: logCareAction, weight: logWeightAction, note: logNoteAction, check: logCheckAction };
/** Saves one log that waited on the phone, and only for the member who made it. Anyone else signed in, or nobody, and it goes on waiting. */
export async function sendKeptAction(who: string, kind: KeepKind, fields: [string, string][]): Promise<Answer> {
  if ((await db()).userId !== who) return { ok: false, message: "", wait: true };
  return Object.hasOwn(ACTIONS, kind) ? ACTIONS[kind](null, formOf(fields)) : { ok: false, message: "That isn't there any more. Refresh the page." };
}
