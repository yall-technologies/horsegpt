"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { useT } from "@core/i18n/client";
import { isVideoFile } from "@core/switches/switches-core";
import { heicToJpeg } from "@features/uploads-documents";
import { AttachMenu } from "./attach-menu";

const BARE_220 = 220;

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


// Admin switches (horsegpt.feature_switches): off = the button is not shown at all.
export type ComposerSwitches = { voice: boolean; camera: boolean; video: boolean };
const ALL_ON: ComposerSwitches = { voice: true, camera: true, video: true };
const MAX_FILES = 6;

export function Composer({ value, onChange, onSend, onStop, busy, autoFocus, onVoice, files = [], onFiles, placeholder, openAttach, switches = ALL_ON, disabledNote, maxChars }: {
  value: string; onChange: (v: string) => void; onSend: () => void; onStop: () => void; busy: boolean;
  autoFocus?: boolean;
  /** Opens hands-free voice mode (from the + menu). */
  onVoice?: () => void;
  files?: File[]; onFiles?: (files: File[]) => void; placeholder?: string; openAttach?: boolean;
  /** Longest question: admin setting chat_question_max_chars (the server checks it again). */
  maxChars: number;
  switches?: ComposerSwitches; disabledNote?: string | null;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const t = useT();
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
    el.style.height = `${Math.min(el.scrollHeight, BARE_220)}px`;
  }, [value]);
  useEffect(() => { if (autoFocus && window.matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true }); }, [autoFocus]);
  useEffect(() => () => rec.current?.stop(), []);

  function toggleMic() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = document.documentElement.lang === "es" ? "es-US" : navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    base.current = value ? value.replace(/\s*$/, " ") : "";
    r.onresult = (e) => {
      let heard = "";
      for (let i = 0; i < e.results.length; i++) heard += e.results[i]?.[0]?.transcript ?? "";
      onChange(base.current + heard);
    };
    r.onend = () => { setListening(false); area.current?.focus({ preventScroll: true }); };
    r.onerror = () => { setListening(false); setNote(t("chat.micFailed")); };
    rec.current = r;
    setNote(null);
    setListening(true);
    r.start();
  }

  async function addFiles(list: FileList | File[] | null) {
    if (!list || !onFiles) return;
    const picked = await Promise.all(Array.from(list).map(heicToJpeg));
    const kept = switches.video ? picked : picked.filter((f) => !isVideoFile(f));
    const next = [...files, ...kept].slice(0, MAX_FILES);
    setNote(kept.length < picked.length ? t("chat.videoOff") : files.length + kept.length > MAX_FILES ? t("chat.tooMany", { n: MAX_FILES }) : null);
    onFiles(next);
  }
  const [dragging, setDragging] = useState(false);

  const canSend = (value.trim().length > 0 || files.length > 0) && !busy && !disabledNote;
  return (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (canSend) onSend(); }}
        onDragOver={onFiles ? (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } } : undefined}
        onDragLeave={() => setDragging(false)}
        onDrop={onFiles ? (e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); } : undefined}
        className={cx("rounded-[28px] border bg-soft focus-within:border-line-strong", dragging ? "border-dashed border-teal" : "border-transparent")}
      >
        {files.length > 0 && (
          <ul aria-label={t("chat.filesToSend")} className="flex flex-wrap gap-2 px-3 pt-3">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex min-h-12 max-w-full items-center gap-2 rounded-[14px] border border-line bg-side py-1 pl-3 pr-1">
                <Icon name={f.type.startsWith("video/") ? "video" : f.type === "application/pdf" || /\.pdf$/i.test(f.name) ? "doc" : "photo"} size={18} className="text-teal-dark" />
                <span className="max-w-[180px] truncate text-[15px] font-semibold" title={f.name}>{f.name}</span>
                <button type="button" aria-label={t("chat.remove", { name: f.name })} onClick={() => onFiles?.(files.filter((_, j) => j !== i))}
                  className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
                  <Icon name="close" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-0.5 p-1.5">
          {onFiles ? <AttachMenu onPick={addFiles} startOpen={openAttach} camera={switches.camera} video={switches.video} onVoice={switches.voice ? onVoice : undefined} /> : null}
          <label htmlFor="question" className="sr-only">{t("chat.yourQuestion")}</label>
          <textarea
            id="question" ref={area} value={value} rows={1} maxLength={maxChars}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends on a keyboard; on phones Enter makes a new line and the send button sends.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
            placeholder={placeholder ?? (files.length ? t("chat.placeholderFiles") : t("chat.placeholder"))}
            className="block min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[17px] leading-[1.4] outline-none placeholder:text-muted"
          />
          {canDictate && switches.voice && (
            <button type="button" onClick={toggleMic} aria-pressed={listening}
              aria-label={listening ? t("chat.stopListening") : t("chat.talk")}
              className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full", listening ? "bg-error-soft text-error" : "text-ink hover:bg-line")}>
              <Icon name="mic" size={22} />
            </button>
          )}
          {busy ? (
            <button type="button" onClick={onStop} aria-label={t("chat.stop")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white">
              <Icon name="stop" size={18} />
            </button>
          ) : (
            <button type="submit" aria-label={t("chat.send")} aria-disabled={!canSend || undefined}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark aria-disabled:cursor-not-allowed">
              <Icon name="send" size={22} />
            </button>
          )}
        </div>
      </form>
      <div aria-live="polite">
        {listening && <p className="mt-2 text-center text-[14px] font-semibold text-ink">{t("chat.listening")}</p>}
        {disabledNote && <p role="status" data-testid="composer-paused" className="mt-2 text-center text-[14px] font-semibold text-ink">{disabledNote}</p>}
        {note && <p id="composer-note" className="mt-2 text-center text-[14px] text-muted">{note}</p>}
      </div>
    </div>
  );
}
