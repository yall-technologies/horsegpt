"use client";
import { useId, useState } from "react";
import { Icon, buttonClass } from "@core/ui";
import { describe, parseSpoken, type Heard, type WordLists } from "../domain/spoken-horse";

type Recognition = { lang: string; interimResults: boolean; start: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null };
type RecognitionCtor = new () => Recognition;
const SPEECH_LANG: Record<string, string> = { en: "en-US", es: "es-US" };
const SAVE_ASK: Record<string, string> = { en: "Check it, then tap Save changes.", es: "Revísalo y toca Guardar cambios." };

function setField(id: string, value: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = value;
}

// Say it (or type it) once: "yegua alazana, nacida en 2019" fills sex, colour, breed and year on the horse form in
// the member's language, and reads it back before anything is saved (spec 6.9). Uses the phone's own speech
// recognition where it has one; typing always works.
export function VoiceFill({ lang, mine, en }: { lang: string; mine: WordLists; en: WordLists }) {
  const id = useId();
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  function apply(text: string) {
    const h: Heard = parseSpoken(text, mine, new Date().getFullYear());
    if (Object.keys(h).length === 0) { setError(lang === "es" ? "No entendí. Inténtalo otra vez." : "Didn't catch that. Try again."); return; }
    setError(null);
    if (h.sex) setField("sex", h.sex);
    const enLabel = (list: "color" | "breed", key?: string) => en[list]?.find((w) => w.key === key)?.label;
    if (h.color) setField("color", enLabel("color", h.color) ?? "");
    if (h.breed) setField("breed", enLabel("breed", h.breed) ?? "");
    if (h.foal_year) setField("foal_year", String(h.foal_year));
    setHeard(describe(h, mine, lang));
  }
  function listen() {
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { setError(lang === "es" ? "Este teléfono no escucha aquí. Escríbelo abajo." : "This phone can't listen here. Type it below."); return; }
    const r = new Ctor();
    r.lang = SPEECH_LANG[lang] ?? "en-US";
    r.interimResults = false;
    r.onresult = (e) => apply(e.results[0]?.[0]?.transcript ?? "");
    r.onerror = () => setError(lang === "es" ? "No te escuché. Inténtalo otra vez." : "Didn't hear you. Try again.");
    r.start();
  }
  return (
    <section aria-label="Say it" className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
      <button type="button" onClick={listen} className={buttonClass("secondary", "md", "justify-self-start")}><Icon name="mic" size={20} />{lang === "es" ? "Dilo" : "Say it"}</button>
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={id} className="grid flex-1 gap-1 text-[14.5px] font-semibold">{lang === "es" ? "O escríbelo" : "Or type it"}
          <input id={id} className="input min-h-12 font-normal" placeholder={lang === "es" ? "yegua alazana, 2019" : "chestnut mare, 2019"}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(e.currentTarget.value); } }} />
        </label>
        <button type="button" className={buttonClass("ghost", "md")} onClick={(e) => { const box = document.getElementById(id); if (box instanceof HTMLInputElement) apply(box.value); e.currentTarget.blur(); }}>
          {lang === "es" ? "Llenar" : "Fill in"}
        </button>
      </div>
      {heard && <p role="status" className="text-[15.5px]"><span className="font-semibold">{heard}.</span> {SAVE_ASK[lang] ?? SAVE_ASK.en}</p>}
      {error && <p role="alert" className="text-[14.5px]">{error}</p>}
    </section>
  );
}
