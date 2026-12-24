"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { FormNote } from "@/components/care/fields";
import { addCommentAction, deleteCommentAction, type FormResult } from "@/app/(app)/video/actions";
import type { Comment, Drawing, Stroke } from "@/lib/data/vision";
import { clock } from "@/lib/vision/kinds";

const W = 1000; // drawing space width; height follows the video's shape
const INK = "#F2C14E";

function StrokeShape({ s, h }: { s: Stroke; h: number }) {
  const pts = s.pts.map(([x, y]) => [x * W, y * h] as const);
  const a = pts[0], b = pts[pts.length - 1];
  if (s.t === "arrow" && pts.length >= 2 && a && b) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const len = 34;
    const head = [ang - 0.45, ang + 0.45].map((t) => `${b[0] - len * Math.cos(t)},${b[1] - len * Math.sin(t)}`);
    return (
      <g stroke={INK} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
        <polyline points={`${head[0]} ${b[0]},${b[1]} ${head[1]}`} />
      </g>
    );
  }
  return <polyline points={pts.map((p) => p.join(",")).join(" ")} stroke={INK} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
}

// Remote coaching on a ride video: play it, pause where it matters, type a comment at that moment and,
// if it helps, draw over the paused frame (freehand or arrows). Tapping a comment jumps to that moment
// and shows its drawing.
export function CoachPlayer({ logId, videoUrl, comments, canDelete }: { logId: string; videoUrl: string | null; comments: Comment[]; canDelete: boolean }) {
  const id = useId();
  const video = useRef<HTMLVideoElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const [atMs, setAtMs] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [tool, setTool] = useState<"pen" | "arrow">("pen");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [live, setLive] = useState<Stroke | null>(null);
  const [showing, setShowing] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    const r = await addCommentAction(prev, fd);
    if (r?.ok) { setBody(""); setStrokes([]); setDrawing(false); }
    return r;
  }, null);
  const h = W / aspect;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const meta = () => { if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight); };
    const tick = () => setAtMs(Math.round(v.currentTime * 1000));
    v.addEventListener("loadedmetadata", meta);
    v.addEventListener("timeupdate", tick);
    v.addEventListener("seeked", tick);
    v.addEventListener("play", () => setShowing(null));
    meta();
    return () => { v.removeEventListener("loadedmetadata", meta); v.removeEventListener("timeupdate", tick); v.removeEventListener("seeked", tick); };
  }, []);

  function point(e: React.PointerEvent): [number, number] {
    const r = svg.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }
  function down(e: React.PointerEvent) {
    if (!drawing) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = point(e);
    setLive({ t: tool, pts: [p, p] });
  }
  function move(e: React.PointerEvent) {
    if (!live) return;
    const p = point(e);
    setLive((s) => (s ? { ...s, pts: s.t === "arrow" ? [s.pts[0] ?? p, p] : s.pts.length < 300 ? [...s.pts, p] : s.pts } : s));
  }
  function up() {
    if (live) {
      const a = live.pts[0], b = live.pts[live.pts.length - 1];
      if (live.pts.length > 2 || (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01)) setStrokes((s) => [...s, live].slice(0, 40));
    }
    setLive(null);
  }

  function startDrawing() {
    video.current?.pause();
    setShowing(null);
    setDrawing(true);
  }
  function jump(c: Comment) {
    const v = video.current;
    if (v) { v.pause(); v.currentTime = c.atMs / 1000; }
    setAtMs(c.atMs);
    setDrawing(false);
    setShowing(c.id);
  }

  const shown: Drawing | null = drawing ? { strokes: live ? [...strokes, live] : strokes } : comments.find((c) => c.id === showing)?.drawing ?? null;
  const drawingJson = strokes.length ? JSON.stringify({ strokes } satisfies Drawing) : "";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid content-start gap-3">
        {videoUrl ? (
          <div className="relative w-full overflow-hidden rounded-[14px] bg-black" style={{ aspectRatio: String(aspect) }}>
            <video ref={video} src={videoUrl} controls={!drawing} playsInline preload="metadata" className="h-full w-full" aria-label="Ride video" />
            {shown && (
              <svg ref={svg} viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" role={drawing ? "img" : undefined}
                aria-label={drawing ? "Drawing area over the paused frame" : "Coach's drawing"} aria-hidden={drawing ? undefined : true}
                className={`absolute inset-0 h-full w-full ${drawing ? "cursor-crosshair touch-none" : "pointer-events-none"}`}
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                {drawing && <rect width={W} height={h} fill="transparent" />}
                {shown.strokes.map((s, i) => <StrokeShape key={i} s={s} h={h} />)}
              </svg>
            )}
          </div>
        ) : (
          <p className="rounded-[14px] border border-line bg-side p-4">This video can only be played by the rider right now. You can still read and add comments.</p>
        )}

        {videoUrl && (
          <div className="flex flex-wrap items-center gap-2">
            {!drawing ? (
              <Button size="sm" icon="pencil" onClick={startDrawing}>Draw on this frame</Button>
            ) : (
              <>
                <div role="group" aria-label="Drawing tool" className="flex gap-2">
                  <Button size="sm" variant={tool === "pen" ? "primary" : "secondary"} aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>Pen</Button>
                  <Button size="sm" variant={tool === "arrow" ? "primary" : "secondary"} aria-pressed={tool === "arrow"} onClick={() => setTool("arrow")}>Arrow</Button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setStrokes((s) => s.slice(0, -1))} disabled={!strokes.length}>Undo</Button>
                <Button size="sm" variant="ghost" onClick={() => { setStrokes([]); setDrawing(false); }}>Stop drawing</Button>
                <span className="text-[14px] text-muted">{strokes.length ? `${strokes.length} mark${strokes.length === 1 ? "" : "s"}` : "Drag on the video to draw"}</span>
              </>
            )}
          </div>
        )}

        <form action={action} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="log" value={logId} />
          <input type="hidden" name="at" value={atMs} />
          <input type="hidden" name="drawing" value={drawingJson} />
          <label htmlFor={`${id}-body`} className="font-semibold">Comment at {clock(atMs)}{strokes.length ? " with your drawing" : ""}</label>
          <textarea id={`${id}-body`} name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} required
            onFocus={() => video.current?.pause()}
            className="input min-h-20 py-3 text-[16.5px] md:text-base" placeholder="For example: eyes up to the next barrel here" />
          <div><Button type="submit" variant="primary" icon="send" disabled={pending}>{pending ? "Adding…" : "Add comment"}</Button></div>
          <FormNote result={result} />
        </form>
      </div>

      <section aria-labelledby={`${id}-list`} className="grid content-start gap-2">
        <h2 id={`${id}-list`} className="text-[18px]">Comments ({comments.length})</h2>
        {comments.length === 0 ? (
          <p className="rounded-[14px] border border-line bg-side p-4 text-[15px]">No comments yet. Pause the video where something happens and add the first one.</p>
        ) : (
          <ol className="grid gap-2">
            {comments.map((c) => (
              <li key={c.id} className={`grid gap-1 rounded-[14px] border p-3 ${showing === c.id ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                <button type="button" onClick={() => jump(c)} className="flex min-h-11 items-start gap-2 text-left">
                  <span className="shrink-0 rounded-[8px] bg-teal px-2 py-0.5 text-[14px] font-semibold text-white">{clock(c.atMs)}</span>
                  <span className="grid gap-0.5">
                    <span className="text-[14px] text-muted">{c.authorName}{c.drawing ? " · with a drawing" : ""}</span>
                    <span className="long-text">{c.body}</span>
                  </span>
                </button>
                {(c.mine || canDelete) && (
                  <form action={deleteCommentAction} className="justify-self-end">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="log" value={logId} />
                    <SureButton again="Tap again to delete" type="submit" size="sm" variant="ghost" icon="trash" aria-label={`Delete comment at ${clock(c.atMs)}`}>Delete</SureButton>
                  </form>
                )}
              </li>
            ))}
          </ol>
        )}
        <p className="flex items-start gap-2 text-[14px] text-muted"><Icon name="lock" className="mt-0.5 shrink-0" />Only you and people you share this horse&apos;s training with can see this video and its comments.</p>
      </section>
    </div>
  );
}
