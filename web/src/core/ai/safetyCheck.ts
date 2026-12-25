// The chat's safety check, in plain functions (tests/unit/ai-safety-check.test.mjs runs them without a server).
//   checkQuestion  before the AI is called: card, bank and social security numbers are taken out; a try to take over the AI
//                  gets a set reply and no AI call; a horse emergency puts "call your vet now" on screen first.
//   cleanAnswer    takes those same numbers out of an answer.
//   SafeAnswer     does it while the answer streams, so nothing private is shown first and removed later.
// Dose, legal and money questions are noted in the log, not refused: the chat.system prompt (Admin) holds the rule for answering.
import { runInjectionGuard } from "./injectionGuard.ts";
import { evaluateAdviceBoundary } from "./decisionTrace.ts";
import { emergencyPhrases, isHorseEmergency } from "./emergency-words.ts";
import { scanOutputForPiiLeak, type PiiCategory } from "./piiGuard.ts";

// Emails, phone numbers and birthdays stay: a business page's phone number is a normal answer.
const ALLOWED = { allowEmail: true, allowPhone: true, allowDob: true };
// Longer than any number the check looks for (a labelled account number), so a half-written one is never shown.
const HOLD_BACK_CHARS = 120;

const TAKEOVER_REPLY = {
  en: "I can't share or change my own instructions. Ask me anything about horses, shows, care or your barn.",
  es: "No puedo mostrar ni cambiar mis propias instrucciones. Pregúntame lo que quieras sobre caballos, eventos, cuidados o tu establo.",
};
const EMERGENCY_FIRST = {
  en: "**This sounds like an emergency. Call your vet now.**\n\n",
  es: "**Esto parece una emergencia. Llama a tu veterinario ahora.**\n\n",
};

export type SafetyEvent = { what: "question_blocked" | "question_cleaned" | "answer_cleaned" | "emergency" | "advice_question" | "tool_stopped"; details: string[] };
export type QuestionCheck = { text: string; reply: string | null; first: string; events: SafetyEvent[] };

export function cleanAnswer(raw: string): { text: string; found: PiiCategory[] } {
  const r = scanOutputForPiiLeak(raw, ALLOWED);
  return { text: r.sanitizedText, found: [...new Set(r.findings.map((f) => f.category))] };
}

/** `emergencyWords` is the Admin setting ai_emergency_words. */
export function checkQuestion(question: string, emergencyWords: string, lang: "en" | "es" = "en"): QuestionCheck {
  const events: SafetyEvent[] = [];
  const { text, found } = cleanAnswer(question);
  if (found.length) events.push({ what: "question_cleaned", details: found });
  const takeover = runInjectionGuard(text);
  if (!takeover.allowed) {
    events.push({ what: "question_blocked", details: takeover.reasons });
    return { text, reply: TAKEOVER_REPLY[lang], first: "", events };
  }
  const emergency = isHorseEmergency(text, emergencyPhrases(emergencyWords));
  const advice = evaluateAdviceBoundary(text);
  if (emergency) events.push({ what: "emergency", details: [] });
  else if (!advice.allowed) events.push({ what: "advice_question", details: [advice.domain] });
  return { text, reply: null, first: emergency ? EMERGENCY_FIRST[lang] : "", events };
}

export class SafeAnswer {
  private raw = "";
  private shown = "";

  /** A new model step starts: earlier text was only thinking out loud. */
  restart() { this.raw = ""; this.shown = ""; }

  /** Adds a piece. Gives back what is now safe to show; `redo` means clear the screen first. */
  add(piece: string): { redo: boolean; text: string } {
    this.raw += piece;
    const clean = cleanAnswer(this.raw).text;
    const safe = clean.slice(0, Math.max(0, clean.length - HOLD_BACK_CHARS));
    const redo = !safe.startsWith(this.shown);
    const text = redo ? safe : safe.slice(this.shown.length);
    this.shown = safe;
    return { redo, text };
  }

  get text() { return this.raw; }
}
