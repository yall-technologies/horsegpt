"use client";
import { useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { useT } from "@core/i18n/client";
import type { Clip } from "@/lib/social-more";
import { clock, fromClock } from "../domain/attachment";
import { RecordButton } from "./record-button";
import type { useAttachment } from "./use-attachment";
import { Tick } from "./tick";

const SPEEDS = [{ s: 0.25, label: "Quarter speed" }, { s: 0.5, label: "Half speed" }, { s: 1, label: "Normal" }, { s: 1.5, label: "One and a half times" }, { s: 2, label: "Twice as fast" }];
const VOICE_MOST = 600, WORD_SECONDS = 3, LABEL_MAX = 80, WORDS_MAX = 200, TENTH = 10;
const round = (n: number) => Math.round(n * TENTH) / TENTH;
type Props = { url: string; clip: Clip; onChange: (c: Clip) => void; sound: ReturnType<typeof useAttachment>; soundOf: string | null; most: number };

/** Changes how a video plays: where it starts and ends, how fast, its words, chapters and sound. The file itself stays whole. */
export function ClipField({ url, clip, onChange, sound, soundOf, most }: Props) {
  const video = useRef<HTMLVideoElement>(null), t = useT();
  const [words, setWords] = useState("");
  const [chapter, setChapter] = useState("");
  const now = () => round(video.current?.currentTime ?? 0);
  const set = (part: Partial<Clip>) => onChange(Object.fromEntries(Object.entries({ ...clip, ...part }).filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && !v.length))) as Clip);
  const lines = clip.words ?? [], marks = clip.chapters ?? [];
  const addWords = () => { if (words.trim()) { const from = now(); set({ words: [...lines, { from, to: from + WORD_SECONDS, text: words.trim() }].sort((a, b) => a.from - b.from) }); setWords(""); } };
  const addMark = () => { if (chapter.trim()) { set({ chapters: [...marks, { at: now(), label: chapter.trim() }].sort((a, b) => a.at - b.at) }); setChapter(""); } };
  return (
    <details className="rounded-[14px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">Trim, speed, words and sound</summary>
      <div className="grid gap-4 px-4 pb-4">
        <video ref={video} src={url} controls playsInline className="max-h-72 w-full bg-ink" aria-label="The video you're changing" />
        <div className="grid gap-2">
          <p className="font-semibold">{t("clip.plays", { from: clock(clip.start ?? 0), to: clip.end ? clock(clip.end) : t("clip.theEnd") })}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => set({ start: now() || undefined })}>Start here</Button>
            <Button size="sm" onClick={() => { const at = now(); if (at > (clip.start ?? 0)) set({ end: at }); }}>End here</Button>
            {(clip.start || clip.end) && <Button size="sm" variant="ghost" onClick={() => set({ start: undefined, end: undefined })}>Use all of it</Button>}
          </div>
          <p className="hint">Play it to the spot you want, then tap.</p>
        </div>
        <div className="field"><label htmlFor="clip-speed">Speed</label>
          <select id="clip-speed" value={clip.speed ?? 1} onChange={(e) => { const s = Number(e.target.value); set({ speed: s === 1 ? undefined : s }); if (video.current) video.current.playbackRate = s; }} className="input min-h-12">{SPEEDS.map(({ s, label }) => <option key={s} value={s}>{label}</option>)}</select></div>
        <div className="grid gap-2">
          <label htmlFor="clip-words" className="font-semibold">Words on the video</label>
          <div className="flex gap-2"><input id="clip-words" value={words} maxLength={WORDS_MAX} onChange={(e) => setWords(e.target.value)} placeholder="What is said here" className="input min-h-12 min-w-0 flex-1" /><Button size="sm" disabled={lines.length >= most} onClick={addWords}>Add here</Button></div>
          <ul className="grid gap-1">{lines.map((w, i) => (
            <li key={`${w.from}-${w.text}`} className="flex items-center gap-2"><span className="num text-muted">{t("clip.wordsFrom", { from: clock(w.from) })}</span>
              <input aria-label={`${w.text} ends at`} defaultValue={clock(w.to)} onBlur={(e) => { const to = fromClock(e.target.value); if (to !== null && to > w.from) set({ words: lines.map((l, j) => (j === i ? { ...l, to } : l)) }); }} className="input min-h-12 w-20" />
              <span className="min-w-0 flex-1 long-text">{w.text}</span><Button size="sm" variant="ghost" icon="close" aria-label={`Take off ${w.text}`} onClick={() => set({ words: lines.filter((_, j) => j !== i) })} /></li>))}</ul>
        </div>
        <div className="grid gap-2">
          <label htmlFor="clip-mark" className="font-semibold">Chapters</label>
          <div className="flex gap-2"><input id="clip-mark" value={chapter} maxLength={LABEL_MAX} onChange={(e) => setChapter(e.target.value)} placeholder="Second barrel" className="input min-h-12 min-w-0 flex-1" /><Button size="sm" disabled={marks.length >= most} onClick={addMark}>Add here</Button></div>
          <ul className="grid gap-1">{marks.map((m, i) => <li key={`${m.at}-${m.label}`} className="flex items-center gap-2"><span className="num text-muted">{clock(m.at)}</span><span className="min-w-0 flex-1 long-text">{m.label}</span><Button size="sm" variant="ghost" icon="close" aria-label={`Take off ${m.label}`} onClick={() => set({ chapters: marks.filter((_, j) => j !== i) })} /></li>)}</ul>
        </div>
        <div className="grid gap-2">
          <Tick on={clip.muted === true} onChange={(muted) => set({ muted })}>Turn the video&rsquo;s own sound off</Tick>
          {sound.held?.url ? <><audio src={sound.held.url} controls className="w-full" aria-label="Your voice over the video" /><Button size="sm" variant="ghost" icon="close" onClick={sound.clear} className="justify-self-start">Take my voice off</Button></>
            : soundOf ? <p>Plays with the sound from {soundOf}&rsquo;s post.</p> : <RecordButton label="Talk over the video" most={VOICE_MOST} onDone={(r) => void sound.take(r.blob, r.name, r.seconds)} />}
        </div>
      </div>
    </details>
  );
}
