"use server";
import { aiDraft, asWords } from "@core/desk/ai-draft";
import { db } from "@core/data/db";
import { isId } from "@core/desk/form";
import { myDeskPages } from "@core/desk/pages";
import { pageAnswers, pageQuestions } from "../data/questions";
import { studioSwitches } from "../data/switches";

const ANSWER_MAX = 2000;

/** A draft from the page's own words and earlier shown answers. The owner reads it and sends it, or doesn't. */
export async function draftAnswer(page: string, question: string): Promise<{ ok: true; draft: string } | { ok: false; error: string }> {
  const gone = { ok: false as const, error: "Reload the page and try again." };
  if (!isId(page) || !isId(question) || !(await studioSwitches()).aiAnswers) return gone;
  const mine = (await myDeskPages()).find((p) => p.id === page), { sb } = await db();
  if (!mine) return gone;
  const [asked, earlier, about] = await Promise.all([pageQuestions(page), pageAnswers(page), sb.from("profiles").select("about,city,state,website").eq("id", page).maybeSingle()]);
  const q = asked.rows.find((r) => r.id === question);
  if (!q) return gone;
  const facts = [`Name: ${mine.name}`, about.data ? JSON.stringify(about.data) : "", ...earlier.rows.filter((a) => a.answer && !a.mine).map((a) => `Asked before: ${a.question} Answered: ${a.answer}`)].filter(Boolean).join("\n");
  return aiDraft("studio.answer", `<facts>\n${facts}\n</facts>\nQuestion: ${q.question}`, asWords(ANSWER_MAX));
}
