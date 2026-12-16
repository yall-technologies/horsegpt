"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { useDismiss } from "@/components/shell/use-dismiss";

export type ModelChoice = "fast" | "deep";
export const MODEL_LABEL: Record<ModelChoice, string> = { fast: "HorseGPT Fast", deep: "HorseGPT Deep" };

// Browser dictation (Chrome, Edge, Safari). Not every browser has it; the mic button hides when missing.
type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start: () => void; stop: () => void;
};
type RecognitionCtor = new () => Recognition;
function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
const noop = () => () => {};

export function Composer({ value, onChange, onSend, onStop, busy, model, onModel, deepAvailable, autoFocus, big }: {
  value: string; onChange: (v: string) => void; onSend: () => void; onStop: () => void; busy: boolean;
  model: ModelChoice; onModel: (m: ModelChoice) => void; deepAvailable: boolean; autoFocus?: boolean; big?: boolean;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const canDictate = useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const base = useRef("");

  // Grow with the text, up to about 8 lines.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);
  useEffect(() => { if (autoFocus && window.matchMedia("(pointer: fine)").matches) area.current?.focus(); }, [autoFocus]);
  useEffect(() => () => rec.current?.stop(), []);

  function toggleMic() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    base.current = value ? value.replace(/\s*$/, " ") : "";
    r.onresult = (e) => {
      let heard = "";
      for (let i = 0; i < e.results.length; i++) heard += e.results[i][0].transcript;
      onChange(base.current + heard);
    };
    r.onend = () => { setListening(false); area.current?.focus(); };
    r.onerror = () => { setListening(false); setNote("The mic didn't pick that up. Check the browser's mic permission, or type instead."); };
    rec.current = r;
    setNote(null);
    setListening(true);
    r.start();
  }

  const canSend = value.trim().length > 0 && !busy;
  return (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (canSend) onSend(); }}
        className="rounded-[28px] border border-line bg-card shadow-[var(--shadow-composer)] focus-within:border-[#CFC4AD]"
      >
        <label htmlFor="question" className="sr-only">Your question</label>
        <textarea
          id="question" ref={area} value={value} rows={big ? 2 : 1} maxLength={2000}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends on a keyboard; on phones Enter makes a new line and the send button sends.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder="Ask HorseGPT anything"
          className={cx("block w-full resize-none bg-transparent px-[18px] pb-1.5 pt-4 text-[16.5px] leading-[1.5] outline-none placeholder:text-muted",
            big ? "min-h-[76px]" : "min-h-[58px]")}
        />
        <div className="flex items-center gap-1 px-2.5 pb-2.5 pt-1.5">
          <button type="button" aria-label="Attach a file or photo" aria-disabled="true" aria-describedby={note ? "composer-note" : undefined}
            onClick={() => setNote("Uploads arrive in the uploads step. For now, type or say what you see.")}
            className="grid h-12 w-12 place-items-center rounded-full text-muted hover:bg-soft md:h-11 md:w-11">
            <Icon name="plus" size={22} />
          </button>
          <ModelPicker model={model} onModel={onModel} deepAvailable={deepAvailable} />
          <span className="flex-1" />
          {canDictate && (
            <button type="button" onClick={toggleMic} aria-pressed={listening}
              aria-label={listening ? "Stop listening" : "Talk instead of typing"}
              className={cx("grid h-12 w-12 place-items-center rounded-full md:h-11 md:w-11",
                listening ? "bg-error-soft text-error" : "text-muted hover:bg-soft")}>
              <Icon name="mic" size={22} />
            </button>
          )}
          {busy ? (
            <button type="button" onClick={onStop} aria-label="Stop answering"
              className="grid h-[52px] w-[52px] place-items-center rounded-full bg-ink text-white md:h-11 md:w-11">
              <Icon name="stop" size={18} />
            </button>
          ) : (
            <button type="submit" aria-label="Send message" aria-disabled={!canSend || undefined}
              className="grid h-[52px] w-[52px] place-items-center rounded-full bg-teal text-white hover:bg-teal-dark aria-disabled:cursor-not-allowed md:h-11 md:w-11">
              <Icon name="send" size={22} />
            </button>
          )}
        </div>
      </form>
      <div aria-live="polite">
        {listening && <p className="mt-2 text-center text-[14px] font-semibold text-ink">Listening… tap the mic again to stop.</p>}
        {note && <p id="composer-note" className="mt-2 text-center text-[14px] text-muted">{note}</p>}
      </div>
    </div>
  );
}

function ModelPicker({ model, onModel, deepAvailable }: { model: ModelChoice; onModel: (m: ModelChoice) => void; deepAvailable: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const option = (m: ModelChoice, sub: string, disabled = false) => (
    <button type="button" role="menuitemradio" aria-checked={model === m} aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled) { onModel(m); setOpen(false); } }}
      className={cx("flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left", disabled ? "cursor-not-allowed" : "hover:bg-soft")}>
      <span className="min-w-0 flex-1">
        <span className={cx("block text-[15px] font-semibold", disabled && "text-muted")}>{MODEL_LABEL[m]}</span>
        <span className="block text-[13.5px] text-muted">{sub}</span>
      </span>
      {model === m && <Icon name="check" className="mt-0.5 text-teal" />}
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`${MODEL_LABEL[model]}, change model`}
        className="inline-flex h-12 items-center gap-1.5 rounded-full px-2.5 text-[15px] font-semibold text-ink hover:bg-soft md:h-11">
        {MODEL_LABEL[model]}<Icon name="chevronDown" size={16} className="text-muted" />
      </button>
      {open && (
        <div role="menu" aria-label="Model"
          className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {option("fast", "Quick answers with sources. Best for most questions.")}
          {option("deep", deepAvailable ? "Takes longer and digs deeper." : "Not switched on yet. HorseGPT Fast answers for now.", !deepAvailable)}
        </div>
      )}
    </div>
  );
}
