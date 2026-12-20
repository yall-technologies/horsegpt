"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { useDismiss } from "@core/ui/use-dismiss";
import { useT } from "@core/i18n/client";
import { isVideoFile } from "@core/switches/switches-core";
import { heicToJpeg } from "@features/uploads-documents";

import type { PresetLabels } from "@core/ai/model-route";

const BARE_220 = 220;
export type ModelChoice = "fast" | "deep";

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

// Files the + button takes: photos (HEIC from iPhones too), PDFs, videos, spreadsheets.
const ACCEPT = "image/*,.heic,.heif,application/pdf,video/*,.mov,.mp4,.csv,.xlsx,.xls";
const ACCEPT_NO_VIDEO = "image/*,.heic,.heif,application/pdf,.csv,.xlsx,.xls";

// Admin switches (horsegpt.feature_switches): off = the button is not shown at all.
export type ComposerSwitches = { voice: boolean; camera: boolean; video: boolean };
const ALL_ON: ComposerSwitches = { voice: true, camera: true, video: true };
const MAX_FILES = 6;

export function Composer({ value, onChange, onSend, onStop, busy, model, onModel, labels, autoFocus, big, files = [], onFiles, placeholder, openAttach, switches = ALL_ON, disabledNote, maxChars }: {
  value: string; onChange: (v: string) => void; onSend: () => void; onStop: () => void; busy: boolean;
  model: ModelChoice; onModel: (m: ModelChoice) => void; labels: PresetLabels; autoFocus?: boolean; big?: boolean;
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
        className={cx("rounded-[28px] border bg-card shadow-[var(--shadow-composer)] focus-within:border-line-strong", dragging ? "border-teal border-dashed" : "border-line")}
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
        <label htmlFor="question" className="sr-only">{t("chat.yourQuestion")}</label>
        <textarea
          id="question" ref={area} value={value} rows={big ? 2 : 1} maxLength={maxChars}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends on a keyboard; on phones Enter makes a new line and the send button sends.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={placeholder ?? (files.length ? t("chat.placeholderFiles") : t("chat.placeholder"))}
          className={cx("block w-full resize-none bg-transparent px-[18px] pb-1.5 pt-4 text-[16.5px] leading-[1.5] outline-none placeholder:text-muted",
            big ? "min-h-[76px]" : "min-h-[58px]")}
        />
        <div className="flex items-center gap-1 px-2.5 pb-2.5 pt-1.5">
          {onFiles ? <AttachMenu onPick={addFiles} startOpen={openAttach} camera={switches.camera} video={switches.video} /> : null}
          <ModelPicker model={model} onModel={onModel} labels={labels} />
          <span className="flex-1" />
          {canDictate && switches.voice && (
            <button type="button" onClick={toggleMic} aria-pressed={listening}
              aria-label={listening ? t("chat.stopListening") : t("chat.talk")}
              className={cx("grid h-12 w-12 place-items-center rounded-full md:h-11 md:w-11",
                listening ? "bg-error-soft text-error" : "text-muted hover:bg-soft")}>
              <Icon name="mic" size={22} />
            </button>
          )}
          {busy ? (
            <button type="button" onClick={onStop} aria-label={t("chat.stop")}
              className="grid h-[52px] w-[52px] place-items-center rounded-full bg-ink text-white md:h-11 md:w-11">
              <Icon name="stop" size={18} />
            </button>
          ) : (
            <button type="submit" aria-label={t("chat.send")} aria-disabled={!canSend || undefined}
              className="grid h-[52px] w-[52px] place-items-center rounded-full bg-teal text-white hover:bg-teal-dark aria-disabled:cursor-not-allowed md:h-11 md:w-11">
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

// The + button: "Photos and files" opens the file picker (several at once); "Take a photo" opens the
// camera on phones. Laptops can also drop files on the message box.
function AttachMenu({ onPick, startOpen, camera, video }: { onPick: (files: FileList | null) => void; startOpen?: boolean; camera: boolean; video: boolean }) {
  const [open, setOpen] = useState(Boolean(startOpen));
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const t = useT();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const item = (icon: "photo" | "camera", label: string, sub: string, input: "pick" | "cam") => (
    <button type="button" role="menuitem" onClick={() => { setOpen(false); (input === "cam" ? cam : pick).current?.click(); }}
      className="flex min-h-14 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left hover:bg-soft">
      <Icon name={icon} size={22} className="text-teal-dark" />
      <span><span className="block text-[15.5px] font-semibold">{label}</span><span className="block text-[13.5px] text-muted">{sub}</span></span>
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={t(video ? "chat.addFiles" : "chat.addFilesNoVideo")} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="grid h-12 w-12 place-items-center rounded-full text-ink hover:bg-soft md:h-11 md:w-11">
        <Icon name="plus" size={22} />
      </button>
      <input ref={pick} type="file" multiple accept={video ? ACCEPT : ACCEPT_NO_VIDEO} className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="attach-files"
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />
      {camera && <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />}
      {open && (
        <div role="menu" aria-label={t("chat.addFilesMenu")}
          className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {item("photo", t("chat.photosFiles"), t(video ? "chat.photosFilesSub" : "chat.photosFilesSubNoVideo"), "pick")}
          {camera && item("camera", t("chat.takePhoto"), t("chat.takePhotoSub"), "cam")}
        </div>
      )}
    </div>
  );
}

function ModelPicker({ model, onModel, labels }: { model: ModelChoice; onModel: (m: ModelChoice) => void; labels: PresetLabels }) {
  const deepAvailable = labels.deep !== null;
  const name = (m: ModelChoice) => labels[m] ?? labels.fast ?? "HorseGPT";
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const t = useT();
  const option = (m: ModelChoice, sub: string, disabled = false) => (
    <button type="button" role="menuitemradio" aria-checked={model === m} aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled) { onModel(m); setOpen(false); } }}
      className={cx("flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left", disabled ? "cursor-not-allowed" : "hover:bg-soft")}>
      <span className="min-w-0 flex-1">
        <span className={cx("block text-[15px] font-semibold", disabled && "text-muted")}>{name(m)}</span>
        <span className="block text-[13.5px] text-muted">{sub}</span>
      </span>
      {model === m && <Icon name="check" className="mt-0.5 text-teal" />}
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
        aria-label={t("chat.changeModel", { model: name(model) })}
        className="inline-flex h-12 items-center gap-1.5 rounded-full px-2.5 text-[15px] font-semibold text-ink hover:bg-soft md:h-11">
        {name(model)}<Icon name="chevronDown" size={16} className="text-muted" />
      </button>
      {open && (
        <div role="menu" aria-label={t("chat.model")}
          className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {option("fast", t("chat.fastSub"))}
          {option("deep", deepAvailable ? t("chat.deepSub") : t("chat.deepOff"), !deepAvailable)}
        </div>
      )}
    </div>
  );
}
