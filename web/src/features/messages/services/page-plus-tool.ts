import "server-only";
import { call } from "./call";
import type { Attachment } from "../domain/attachment";

// Page channel extras (BarnLine BL-35): ask, answer and close questions; the follow QR token; suggest a post and the
// team's post or decline; photo, video-note and voice updates (with the voice transcript); keeping a translation of a
// public update.
type In = { page?: string; question?: string; text?: string; choices?: string[] | null; choice?: number | null; id?: string;
  post?: boolean; files?: Attachment[]; clientId?: string | null; fresh?: boolean; message?: string; lang?: string };
type Tool = "ask" | "answer" | "close" | "qr" | "suggest" | "decide" | "media" | "transcript" | "keep_translation";

export function pagePlusTool(tool: Tool, i: In) {
  switch (tool) {
    case "ask": return call<string>("page_question_ask", { p_page: i.page, p_question: i.text, p_choices: i.choices ?? null });
    case "answer": return call<null>("page_answer", { p_question: i.question, p_choice: i.choice ?? null, p_answer: i.choice == null ? i.text : null });
    case "close": return call<null>("page_question_close", { p_question: i.question });
    case "qr": return call<string>("page_qr_token", { p_page: i.page, p_new: Boolean(i.fresh) });
    case "suggest": return call<string>("page_suggest", { p_page: i.page, p_body: i.text ?? null, p_pieces: i.files ?? [] });
    case "decide": return call<string | null>("page_suggestion_decide", { p_id: i.id, p_post: Boolean(i.post), p_body: i.text ?? null });
    case "media": return call<string>("page_update_media", { p_page: i.page, p_body: i.text ?? null, p_pieces: i.files ?? [], p_client_id: i.clientId ?? null });
    case "transcript": return call<null>("dm_set_transcript", { p_message: i.message, p_text: i.text });
    default: return call<null>("page_translation_put", { p_message: i.message, p_lang: i.lang, p_body: i.text });
  }
}
