export type TextField = HTMLInputElement | HTMLTextAreaElement;
type Traits = { tag: string; type: string; inputMode: string; autocomplete: string; locked: boolean; ownMic: boolean };

const WORDS = new Set(["text", "search"]);
const NOT_WORDS = new Set(["numeric", "decimal", "tel", "email", "url", "none"]);
const PRIVATE = /password|one-time-code|^cc-/;

// Boxes for words can be spoken. Numbers, codes, cards, emails and passwords can't, and boxes with their own microphone keep it.
export function speakable(f: Traits): boolean {
  if (f.locked || f.ownMic || PRIVATE.test(f.autocomplete) || NOT_WORDS.has(f.inputMode)) return false;
  return f.tag === "TEXTAREA" || (f.tag === "INPUT" && WORDS.has(f.type));
}

export function speakableField(el: EventTarget | null): TextField | null {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return null;
  const ok = speakable({ tag: el.tagName, type: el.type, inputMode: el.inputMode, autocomplete: el.autocomplete, locked: el.readOnly || el.disabled, ownMic: "ownMic" in el.dataset });
  return ok ? el : null;
}
