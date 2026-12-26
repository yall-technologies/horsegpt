"use client";
import { useRef, useState } from "react";
import { formatMs } from "@/lib/tools/runs";
import { clampPan, type Comment } from "../../domain/drawing";
import { clock } from "../../domain/kinds";
import type { NPoint } from "../../domain/run-types";
import { CommentForm } from "./comment-form";
import { CommentList } from "./comment-list";
import { Controls, playerKeys, type View } from "./controls";
import { DrawTools } from "./draw-tools";
import { DrawingLayer } from "./drawing-layer";
import { RunPanels, type PlayerRun } from "./run-panels";
import { useDrawing } from "./use-drawing";
import { usePlayer } from "./use-player";
import { ZoomFrame } from "./zoom-frame";
import { MS_PER_SECOND } from "../../domain/units";

/** A comment's drawing stays up only this close to its moment. */
const NEAR_MS = 100;
type Props = {
  logId: string; videoUrl: string | null; comments: Comment[]; voiceUrls: Record<string, string>; canDelete: boolean; canComment: boolean; speeds: number[];
  voiceSeconds: number | null; canAskFrame: boolean; audienceNote: string; run: PlayerRun | null;
};

/** A run's video with slow motion, drawing, comments, voice notes and marking. */
export function RunPlayer({ logId, videoUrl: given, comments, voiceUrls, canDelete, canComment, speeds, voiceSeconds, canAskFrame, audienceNote, run }: Props) {
  // Every save reads the page again, and that signs a new address for the same video. The first one is kept, so the video stays where it is.
  const [videoUrl, setVideoUrl] = useState(given);
  if (!videoUrl && given) setVideoUrl(given);
  const [videoRef, player] = usePlayer(videoUrl);
  const sketch = useDrawing();
  const frame = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ mirror: false, zoom: 1, pan: { x: 0, y: 0 } });
  const [layer, setLayer] = useState<SVGGElement | null>(null);
  const [tapper, setTapper] = useState<{ take: (p: NPoint, atMs: number) => void } | null>(null);
  const [showing, setShowing] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);

  const change = (next: Partial<View>) => setView((v) => { const all = { ...v, ...next }; return { ...all, pan: clampPan(all.pan, all.zoom) }; });
  const pan = (x: number, y: number) => setView((v) => ({ ...v, pan: clampPan({ x: v.pan.x + x, y: v.pan.y + y }, v.zoom) }));
  const toPicture = () => frame.current?.scrollIntoView({ block: "nearest" });
  const startDrawing = () => { toPicture(); player.pause(); setTapper(null); setShowing(null); sketch.start(); };
  const show = (c: Comment) => { toPicture(); player.pause(); player.seek(c.atMs); sketch.stop(); setShowing(c.id); };
  const startMs = run?.startMs ?? null;
  const runClock = startMs === null ? clock(player.atMs) : player.atMs < startMs ? "Before the start" : `Run ${formatMs(player.atMs - startMs)}`;
  const shown = sketch.on ? sketch.shown : (!player.playing && comments.find((c) => c.id === showing && Math.abs(player.atMs - c.atMs) < NEAR_MS)?.drawing?.strokes) || [];
  const picture = {
    atMs: player.atMs, aspect: player.aspect, mirror: view.mirror, layer, picking: tapper !== null, seek: (ms: number) => { player.pause(); player.seek(ms); },
    pick: (take: (p: NPoint, atMs: number) => void) => { toPicture(); player.pause(); sketch.stop(); setShowing(null); setTapper({ take }); },
    stop: () => setTapper(null),
  };
  const tap = tapper && (([x, y]: [number, number]) => { player.pause(); tapper.take({ x, y }, Math.round((videoRef.current?.currentTime ?? 0) * MS_PER_SECOND)); });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {videoUrl ? (
        <div role="group" aria-label="Video player. Space plays or pauses, arrows step one frame, shift and an arrow steps one second." tabIndex={0}
          onKeyDown={(e) => playerKeys(e, player)} className="grid content-start gap-3">
          {/* The picture stays in sight while the tools under it are used. */}
          <div ref={frame} className="top-16 z-10 scroll-mt-32 bg-main [@media(min-height:600px)]:sticky">
            <ZoomFrame aspect={player.aspect} view={view} clock={runClock} onDraw={sketch.on ? sketch.draw : null} onTap={tap} onPan={pan}>
              <video ref={videoRef} src={videoUrl} crossOrigin={canAskFrame ? "anonymous" : undefined} playsInline preload="metadata" className="h-full w-full" aria-label="Video of the run" />
              <DrawingLayer strokes={shown} aspect={player.aspect} mirror={view.mirror} panelRef={setLayer} />
            </ZoomFrame>
          </div>
          {!sketch.on && <Controls player={player} speeds={speeds} view={view} onView={change} />}
          {canComment && <DrawTools sketch={sketch} onStart={startDrawing} />}
          <RunPanels logId={logId} videoUrl={videoUrl} run={run} canAskFrame={canAskFrame} picture={picture} onPause={player.pause} />
        </div>
      ) : (
        <p className="content-start rounded-[14px] border border-line bg-side p-4">
          This video can only be played by the rider right now. {canComment ? "You can still read and add comments." : "You can still read the comments."}
        </p>
      )}

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        {canComment ? (
          <CommentForm logId={logId} atMs={player.atMs} strokes={sketch.strokes} replyTo={replyTo} voiceSeconds={voiceSeconds} onPause={player.pause}
            onSent={() => { if (!replyTo) sketch.stop(); setReplyTo(null); }} onCancelReply={() => setReplyTo(null)} />
        ) : (
          <p className="rounded-[14px] border border-line bg-side p-4">Only people who can talk with this rider can comment here.</p>
        )}
        <CommentList logId={logId} comments={comments} voiceUrls={voiceUrls} canDelete={canDelete} canComment={canComment} audienceNote={audienceNote}
          showing={showing} onShow={show} onReply={setReplyTo} />
      </div>
    </div>
  );
}
