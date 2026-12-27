"use server";
import { redirect } from "next/navigation";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { id as idIn, say, text, type FormResult } from "../domain/form";
import { readFacts } from "../domain/read-facts";
import { after } from "../services/after";

/** Saves who takes a horse, what it needs and the money set aside. One plan per horse. */
export async function planSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  const horse = idIn(f, "horse");
  if (!horse) return say(false, "Pick a horse.");
  const money = readFacts([{ key: "money", label: "Money set aside", type: "money", required: false }], (k) => text(f, k, BOXES.line));
  if ("problem" in money) return say(false, money.problem);
  const line = (k: string, max: number) => text(f, k, max);
  const plan = {
    guardian_name: line("guardian_name", BOXES.name), guardian_contact: line("guardian_contact", BOXES.line), backup_name: line("backup_name", BOXES.name), backup_contact: line("backup_contact", BOXES.line),
    money_cents: money.facts.money ?? null, money_where: line("money_where", BOXES.place), care: line("care", BOXES.care), wishes: line("wishes", BOXES.care), papers_at: line("papers_at", BOXES.place),
  };
  const r = await change<string>("care_plan_save", { p_animal: horse, p: plan });
  if (!r.ok) return say(false, r.error);
  after(r, "");
  redirect(`/deal-papers/care-plans/${r.id}`);
}
