"use client";
import { useId, useState } from "react";
import { Icon, buttonClass, cx } from "@core/ui";
import { kindOfFile, type Attachment } from "../domain/attachment";
import { pairLive } from "../domain/media";
import type { SendLimits } from "../services/send-limits";
import type { MediaSwitches } from "../services/media-switches";
import type { StickerPack } from "../services/sticker-packs";
import { useRecorder } from "./use-recorder";
import { useUploader } from "./use-uploader";
import { shrinkImage } from "./shrink-image";
import { VoiceTrim, trimFields, type Trim } from "./voice-trim";
import { VideoNoteButton } from "./video-note-button";
import { ScanButton } from "./scan-button";
import { StickerPicker } from "./sticker-picker";

// Add photos (HD or standard, with a small copy for low-data readers, live photos paired with their clip), files, a
// trimmed voice message (M12), a round video note, a scanned page or a sticker. Sizes and lengths come from the admin
// panel; each piece hides when Admin turns it off.
const EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" };

export function AttachBar({ threadId, limits, media, hdDefault, stickers, viewOnce = false, page }: {
  threadId: string; limits: SendLimits; media: MediaSwitches; hdDefault: boolean; stickers: StickerPack[]; viewOnce?: boolean; page?: string;
}) {
  const id = useId();
  const up = useUploader(threadId, limits.fileMb, page);
  const voice = useRecorder(limits.voiceSeconds);
  const [hd, setHd] = useState(hdDefault);
  const [once, setOnce] = useState(false);
  const [trim, setTrim] = useState<Trim | null>(null);

  async function photo(f: File, motion?: File): Promise<Attachment> {
    const full = media.hd && hd ? f : await shrinkImage(f, limits.photoPx);
    const small = await shrinkImage(f, limits.previewPx);
    const a: Attachment = { kind: "photo", path: await up.put(full, f.name), name: f.name, quality: media.hd && hd ? "hd" : "standard" };
    if (small !== f && small.size < full.size) a.preview = await up.put(small, `small-${f.name}`);
    if (motion) a.live = await up.put(motion, motion.name);
    return a;
  }

  async function onFiles(input: HTMLInputElement) {
    const list = Array.from(input.files ?? []);
    if (!list.length) return;
    await up.run(async () => {
      const groups = media.livePhotos ? pairLive(list) : list.map((still) => ({ still, motion: undefined }));
      const out: Attachment[] = [];
      for (const g of groups) {
        const kind = kindOfFile(g.still.type);
        out.push(kind === "photo" ? await photo(g.still, g.motion) : { kind, path: await up.put(g.still, g.still.name), name: g.still.name });
      }
      return out;
    }, null, viewOnce && once);
    if (once) setOnce(false);
    input.value = "";
  }

  async function sendVoice() {
    const clip = voice.clip;
    if (!clip) return;
    const extra = trim && media.voiceTrim ? trimFields(trim, clip.seconds) : {};
    const ok = await up.run(async () => [{ kind: "voice", path: await up.put(clip.blob, `voice.${EXT[clip.type] ?? "webm"}`), seconds: clip.seconds, ...extra }],
      clip.transcript || null);
    if (ok) { voice.clear(); setTrim(null); }
  }

  const small = buttonClass("secondary", "md", "min-h-12");
  const error = up.error ?? voice.error;
  return (
    <div className="grid gap-2">
      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <input id={id} type="file" multiple accept={viewOnce && once ? "image/*,video/*" : "image/*,video/*,application/pdf"} className="sr-only" onChange={(e) => void onFiles(e.currentTarget)} />
        <label htmlFor={id} className={cx(small, up.busy && "pointer-events-none opacity-60")}><Icon name="image" size={18} />Photo or file</label>
        {media.hd && (
          <label className="inline-flex min-h-12 items-center gap-2 px-1 font-semibold">
            <input type="checkbox" checked={hd} onChange={(e) => setHd(e.target.checked)} className="h-6 w-6" />HD
          </label>
        )}
        {viewOnce && (
          <label className="inline-flex min-h-12 items-center gap-2 px-1 font-semibold">
            <input type="checkbox" checked={once} onChange={(e) => setOnce(e.target.checked)} className="h-6 w-6" />View once
          </label>
        )}
        {media.scanning && <ScanButton up={up} photoPx={limits.photoPx} />}
        {media.stickers && <StickerPicker up={up} packs={stickers} />}
        {voice.recording ? (
          <button type="button" onClick={voice.stop} className={buttonClass("primary", "md", "min-h-12")}>
            <Icon name="stop" size={18} />Stop <span className="num">{voice.seconds}s</span>
          </button>
        ) : !voice.clip && <button type="button" onClick={() => void voice.start()} disabled={up.busy} className={small}><Icon name="mic" size={18} />Voice message</button>}
        {voice.clip && !voice.recording && (
          <>
            <button type="button" onClick={() => void sendVoice()} disabled={up.busy} className={buttonClass("primary", "md", "min-h-12")}>
              <Icon name="send" size={18} />{up.busy ? "Sending…" : `Send voice (${voice.clip.seconds}s)`}
            </button>
            {media.voiceTrim && voice.clip.seconds > 1 && !trim && <button type="button" onClick={() => setTrim({ start: 0, end: voice.clip?.seconds ?? 1 })} className={small}>Trim</button>}
            <button type="button" onClick={() => { voice.clear(); setTrim(null); }} disabled={up.busy} className={small}>Discard</button>
          </>
        )}
        {up.busy && !voice.clip && <span role="status" className="text-[14px] text-muted">Uploading…</span>}
      </div>
      {voice.clip && trim && <VoiceTrim seconds={voice.clip.seconds} trim={trim} onChange={setTrim} />}
      {voice.clip?.transcript && !voice.recording && <p className="text-[15px] text-muted">&ldquo;{voice.clip.transcript}&rdquo;</p>}
      {media.videoNotes && <VideoNoteButton up={up} maxSeconds={limits.videoNoteSeconds} />}
    </div>
  );
}
