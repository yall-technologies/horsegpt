"use client";
import { useId, type KeyboardEvent } from "react";
import { Button } from "@core/ui/button";
import { clock } from "../../domain/kinds";
import { looping, type Player } from "./use-player";

const SECOND_MS = 1000;
export const MAX_ZOOM = 4;
const PAN_STEP = 0.2;
export type View = { mirror: boolean; zoom: number; pan: { x: number; y: number } };

/** Space plays and pauses, arrows step a frame, shift and an arrow step a second. Never while typing. */
export function playerKeys(e: KeyboardEvent, player: Player) {
  const el = e.target as HTMLElement;
  if (el.isContentEditable || el.closest("input:not([type=range]), textarea, select, audio") || e.ctrlKey || e.metaKey || e.altKey) return;
  const way = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
  if (e.key === " " && !el.closest("button, a, summary")) player.toggle();
  else if (way && e.shiftKey) player.nudge(way * SECOND_MS);
  else if (way) player.step(way);
  else return;
  e.preventDefault();
}

/** Play, step, speed, loop, flip and zoom. */
export function Controls({ player, speeds, view, onView }: { player: Player; speeds: number[]; view: View; onView: (change: Partial<View>) => void }) {
  const id = useId();
  const { loop } = player;
  const move = (x: number, y: number) => onView({ pan: { x: view.pan.x + x, y: view.pan.y + y } });
  return (
    <div className="grid gap-2">
      <label htmlFor={`${id}-scrub`} className="sr-only">Place in the video</label>
      <input id={`${id}-scrub`} type="range" min={0} max={player.lengthMs} value={Math.min(player.atMs, player.lengthMs)} aria-valuetext={clock(player.atMs)}
        onChange={(e) => { player.pause(); player.seek(Number(e.target.value)); }} className="min-h-11 w-full" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={player.toggle}>{player.playing ? "Pause" : "Play"}</Button>
        <Button size="sm" onClick={() => player.step(-1)}>Back a frame</Button>
        <Button size="sm" onClick={() => player.step(1)}>Forward a frame</Button>
      </div>
      <div role="group" aria-label="Playing speed" className="flex flex-wrap gap-2">
        {speeds.map((s) => <Button key={s} size="sm" variant={player.speed === s ? "primary" : "secondary"} aria-pressed={player.speed === s} onClick={() => player.setSpeed(s)}>{s}x</Button>)}
      </div>
      <details className="rounded-[12px] border border-line bg-card px-3">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Loop, flip and zoom</summary>
        <div className="grid gap-2 pb-3">
          <div role="group" aria-label="Loop" className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => player.setLoop((l) => ({ a: player.atMs, b: l.b !== null && l.b > player.atMs ? l.b : null }))}>Loop from here</Button>
            <Button size="sm" onClick={() => player.setLoop((l) => ({ a: l.a ?? 0, b: player.atMs }))}>Loop to here</Button>
            {(loop.a !== null || loop.b !== null) && <Button size="sm" variant="ghost" onClick={() => player.setLoop({ a: null, b: null })}>Stop the loop</Button>}
            <span aria-live="polite" className="text-[14px] text-muted">
              {looping(loop) ? `Looping ${clock(loop.a)} to ${clock(loop.b)}` : loop.a !== null ? `Loop starts at ${clock(loop.a)}. Now pick where it ends.` : ""}
            </span>
          </div>
          <div role="group" aria-label="Picture" className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={view.mirror ? "primary" : "secondary"} aria-pressed={view.mirror} onClick={() => onView({ mirror: !view.mirror })}>Flip</Button>
            <Button size="sm" onClick={() => onView({ zoom: Math.max(1, view.zoom - 1) })} disabled={view.zoom <= 1}>Zoom out</Button>
            <Button size="sm" onClick={() => onView({ zoom: Math.min(MAX_ZOOM, view.zoom + 1) })} disabled={view.zoom >= MAX_ZOOM}>Zoom in</Button>
            <span aria-live="polite" className="text-[14px] text-muted">{view.zoom}x</span>
          </div>
          {view.zoom > 1 && (
            <div role="group" aria-label="Move the zoomed picture" className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => move(PAN_STEP, 0)}>Look left</Button>
              <Button size="sm" onClick={() => move(-PAN_STEP, 0)}>Look right</Button>
              <Button size="sm" onClick={() => move(0, PAN_STEP)}>Look up</Button>
              <Button size="sm" onClick={() => move(0, -PAN_STEP)}>Look down</Button>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
