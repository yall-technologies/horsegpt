"use client";
import { Icon, buttonClass } from "@core/ui";
import type { useUploader } from "./use-uploader";
import { useVideoRecorder } from "./use-video-recorder";

// Round video note: record with the front camera (Admin's longest length), look at it, then send or discard.
export function VideoNoteButton({ up, maxSeconds }: { up: ReturnType<typeof useUploader>; maxSeconds: number }) {
  const v = useVideoRecorder(maxSeconds);
  const small = buttonClass("secondary", "md", "min-h-12");
  async function send() {
    const clip = v.clip;
    if (!clip) return;
    const ext = clip.type.includes("mp4") ? "mp4" : "webm";
    const ok = await up.run(async () => [{ kind: "video_note", path: await up.put(clip.blob, `note.${ext}`), seconds: clip.seconds }]);
    if (ok) v.clear();
  }
  return (
    <div className="grid gap-2">
      {v.error && <p role="alert" className="error-box">{v.error}</p>}
      <video ref={(n) => { if (n && n.srcObject !== v.live) n.srcObject = v.live; }} muted playsInline autoPlay aria-label="Camera" className={v.recording ? "h-[200px] w-[200px] rounded-full object-cover" : "hidden"} />
      <div className="flex flex-wrap gap-2">
        {v.recording ? (
          <button type="button" onClick={v.stop} className={buttonClass("primary", "md", "min-h-12")}><Icon name="stop" size={18} />Stop <span className="num">{v.seconds}s</span></button>
        ) : !v.clip && <button type="button" onClick={() => void v.start()} disabled={up.busy} className={small}><Icon name="video" size={18} />Video note</button>}
        {v.clip && !v.recording && (
          <>
            <button type="button" onClick={() => void send()} disabled={up.busy} className={buttonClass("primary", "md", "min-h-12")}>
              <Icon name="send" size={18} />{up.busy ? "Sending…" : `Send video note (${v.clip.seconds}s)`}
            </button>
            <button type="button" onClick={v.clear} disabled={up.busy} className={small}>Discard</button>
          </>
        )}
      </div>
    </div>
  );
}
