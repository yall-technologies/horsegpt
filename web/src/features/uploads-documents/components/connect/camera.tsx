"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { addCameraAction } from "../../actions/add-camera-action";
import type { FormResult } from "../../domain/connect-actions-shared";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button, Icon } from "@core/ui";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import type { CameraKind } from "../../domain/connect-data-shared";
import { HorseOptions } from "@/components/horses/horse-options";

const REFRESH_MS = 10_000;

export const KIND_LABEL: Record<CameraKind, string> = {
  hls: "Live video stream (.m3u8 link)",
  mjpeg: "Motion picture stream (MJPEG)",
  image: "Still picture that updates",
  page: "The camera's own web page",
};

function guessKind(url: string): CameraKind {
  if (/\.m3u8(\?|$)/i.test(url)) return "hls";
  if (/mjpe?g|video\.cgi|faststream/i.test(url)) return "mjpeg";
  if (/\.(jpe?g|png)(\?|$)|snapshot|snap\.cgi/i.test(url)) return "image";
  return "page";
}

export function CameraForm({ barns, horses }: { barns: { id: string; name: string }[]; horses: { id: string; name: string }[] }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addCameraAction, null);
  const [kind, setKind] = useState<CameraKind>("page");
  const [touched, setTouched] = useState(false);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-4">
      <Field label="Camera name" htmlFor="cam-name"><TextInput id="cam-name" name="name" required maxLength={80} placeholder="For example: Foaling stall" /></Field>
      <Field label="Camera link" htmlFor="cam-url" hint="Starts with https://. See 'How to find your camera's link' below.">
        <TextInput id="cam-url" name="url" type="url" required maxLength={500} pattern="https://.+" placeholder="https://" aria-describedby="cam-url-hint"
          onChange={(e) => { if (!touched) setKind(guessKind(e.target.value)); }} />
      </Field>
      <Field label="What kind of link is it?" htmlFor="cam-kind">
        <Select id="cam-kind" name="kind" value={kind} onChange={(e) => { setTouched(true); setKind(e.target.value as CameraKind); }}>
          {(Object.keys(KIND_LABEL) as CameraKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {barns.length > 0 && (
          <Field label="Barn (optional)" htmlFor="cam-barn" hint="Your barn team can watch it too.">
            <Select id="cam-barn" name="barn" defaultValue="" aria-describedby="cam-barn-hint"><option value="">Just me</option>{barns.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
          </Field>
        )}
        {horses.length > 0 && (
          <Field label="Horse (optional)" htmlFor="cam-horse">
            <Select id="cam-horse" name="horse" defaultValue=""><option value="">No horse</option><HorseOptions horses={horses} /></Select>
          </Field>
        )}
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="camera" className="justify-self-start">Save camera</Submit>
    </form>
  );
}

// Plays a camera link. HLS: native video (Safari, iPhone, many Android phones) or hls.js (loaded only here).
// MJPEG: an <img> the browser keeps updating. Still picture: refreshed every 10 seconds. Page: open it.
export function CameraView({ name, url, kind }: { name: string; url: string; kind: CameraKind }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (kind !== "hls" || !video.current) return;
    const v = video.current;
    let destroy: (() => void) | null = null;
    let cancelled = false;
    if (v.canPlayType("application/vnd.apple.mpegurl")) {
      v.src = url;
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) { setProblem("This browser can't play live streams. Try Safari or Chrome."); return; }
        const hls = new Hls({ lowLatencyMode: true });
        hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) setProblem("The stream didn't load. The camera may be off, or the link may have changed."); });
        hls.loadSource(url);
        hls.attachMedia(v);
        destroy = () => hls.destroy();
      }).catch(() => setProblem("The video player didn't load. Check your signal and reload."));
    }
    return () => { cancelled = true; destroy?.(); };
  }, [kind, url]);

  useEffect(() => {
    if (kind !== "image" || paused) return;
    const t = setInterval(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, [kind, paused]);

  if (kind === "page") {
    return (
      <div className="grid gap-3 rounded-[16px] border border-line bg-side p-5">
        <p>This camera plays on its own page. It opens in a new tab.</p>
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary min-h-12 justify-self-start no-underline"><Icon name="video" size={20} />Open {name}<span className="sr-only"> (opens in a new tab)</span></a>
      </div>
    );
  }
  const src = kind === "image" ? `${url}${url.includes("?") ? "&" : "?"}hg=${tick}` : url;
  return (
    <div className="grid gap-2">
      <div className="overflow-hidden rounded-[16px] border border-line bg-ink">
        {kind === "hls" ? (
          <video ref={video} controls muted autoPlay playsInline className="aspect-video w-full" aria-label={`Live: ${name}`}
            onError={() => setProblem("The stream didn't load. The camera may be off, or the link may have changed.")} />
        ) : (
          // A member's own camera link, refreshed every few seconds: shown as-is (unoptimized), never proxied.
          <Image unoptimized src={src} width={1280} height={720} alt={`Camera: ${name}`} className="aspect-video w-full object-contain" onError={() => setProblem("The camera picture didn't load. The camera may be off, or the link may have changed.")} />
        )}
      </div>
      {problem && <p role="alert" className="error-box">{problem} <a href={url} target="_blank" rel="noopener noreferrer">Open the link directly<span className="sr-only"> (opens in a new tab)</span></a></p>}
      {kind === "image" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon="retry" onClick={() => { setProblem(null); setTick((n) => n + 1); }}>Refresh now</Button>
          <Button size="sm" variant="ghost" onClick={() => setPaused((p) => !p)}>{paused ? "Turn on auto refresh" : "Pause auto refresh"}</Button>
          <span className="text-[14.5px] text-muted">{paused ? "Auto refresh is off." : "Updates every 10 seconds."}</span>
        </div>
      )}
    </div>
  );
}
