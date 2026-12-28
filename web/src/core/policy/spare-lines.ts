// The lines a member sees when the AI can't answer as usual are Admin settings. These are only the spare copies, for when
// the settings can't be read: that is often the very moment such a line is needed.
export const SPARE_LINES = {
  chat_line_general: "Anything here without a source number is general knowledge, not checked.",
  chat_line_unfinished: "_This answer ran out of time before it was finished. Ask me to carry on and I'll pick up from here._",
  chat_line_ai_paused: "HorseGPT's AI is paused right now. Your chats and records are still here.",
  chat_line_month_paused: "HorseGPT's AI is paused for this month. It starts again on the 1st. Thanks for your patience.",
  chat_line_busy: "HorseGPT can't reach its answer service right now. Send it again in a minute. If it keeps happening, email support@horsegpt.com.",
  chat_line_failed: "Something went wrong answering. Send it again.",
  chat_line_empty: "I couldn't put an answer together that time. Ask again, maybe with a few more details.",
  chat_line_ready: "Here's what I found. Tap a button below to open it, already filled in.",
  chat_line_button: "Here's what you asked for. Tap the button to carry on; it opens filled in, so one more tap finishes it.",
  upload_line_ai_paused: "HorseGPT's AI is paused right now, so files can't be read. Try again a little later.",
} as const;
export type MemberLine = keyof typeof SPARE_LINES;
