import "server-only";
import { ask } from "@core/desk/call";

export type Question = { id: string; question: string; status: "open" | "answered" | "closed"; asked_at: string; who: string | null; answer: string | null; answered_at: string | null; show_public: boolean };
export type ShownAnswer = { id: string; question: string; answer: string | null; answered_at: string | null; mine: boolean; status: string };

export const pageQuestions = (page: string) => ask<Question>("page_questions", { p_page: page });
export const pageAnswers = (page: string) => ask<ShownAnswer>("page_answers", { p_page: page });
