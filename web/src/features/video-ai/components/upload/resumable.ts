"use client";
import { supabaseBrowser } from "@core/supabase/client";
import { BACKOFF_MS, chunkEnd, NoSignal, tusMetadata, worthRetrying } from "../../domain/upload-plan";

// Sends a big video in pieces (the TUS protocol), so a dropped signal only costs the piece that was on the way.
const TUS = "1.0.0";
const CREATED = 201;
const SENT = 204;

/** The signed-in member's pass for storage, read fresh each time so a long send never runs on an old one. */
export async function sendSession(): Promise<{ userId: string; token: string; apikey: string; base: string }> {
  const { data, error } = await supabaseBrowser().auth.getSession();
  if (!data.session) {
    if (!navigator.onLine || error?.name === "AuthRetryableFetchError") throw new NoSignal();
    throw new Error("Sign in again to send the video.");
  }
  return { userId: data.session.user.id, token: data.session.access_token, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, base: process.env.NEXT_PUBLIC_SUPABASE_URL! };
}

type Answer = { status: number; header: (name: string) => string | null };
type Ask = { method: string; url: string; headers: Record<string, string>; body?: Blob; sent?: (bytes: number) => void; signal?: AbortSignal };

async function ask({ method, url, headers, body, sent, signal }: Ask): Promise<Answer> {
  const { token, apikey } = await sendSession();
  if (signal?.aborted) throw new Error("Stopped.");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    const end = () => signal?.removeEventListener("abort", stop);
    xhr.open(method, url);
    for (const [k, v] of Object.entries({ Authorization: `Bearer ${token}`, apikey, "Tus-Resumable": TUS, ...headers })) xhr.setRequestHeader(k, v);
    if (sent) xhr.upload.onprogress = (e) => sent(e.loaded);
    xhr.onload = () => { end(); resolve({ status: xhr.status, header: (name) => xhr.getResponseHeader(name) }); };
    xhr.onerror = () => { end(); reject(new NoSignal()); };
    xhr.onabort = () => { end(); reject(new Error("Stopped.")); };
    signal?.addEventListener("abort", stop, { once: true });
    xhr.send(body ?? null);
  });
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Where to send the pieces, or null when this server can't take them. */
async function open(path: string, size: number, contentType: string, signal?: AbortSignal): Promise<string | null> {
  const endpoint = `${process.env.NEXT_PUBLIC_SUPABASE_URL!}/storage/v1/upload/resumable`;
  try {
    const res = await ask({
      method: "POST", url: endpoint, signal,
      headers: { "Upload-Length": String(size), "Upload-Metadata": tusMetadata({ bucketName: "records", objectName: path, contentType, cacheControl: "3600" }), "x-upsert": "false" },
    });
    const at = res.header("Location");
    if (res.status !== CREATED || !at) return null;
    // The member's pass goes with every piece, so the pieces only ever go back to our own storage.
    const to = new URL(at, endpoint);
    return to.origin === new URL(endpoint).origin ? to.toString() : null;
  } catch (e) {
    if (e instanceof NoSignal) return null;
    throw e;
  }
}

/** How far the server got, or null when it couldn't be asked. */
async function reached(url: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const res = await ask({ method: "HEAD", url, headers: {}, signal });
    const offset = res.header("Upload-Offset");
    return offset === null ? null : Number(offset);
  } catch (e) {
    if (e instanceof NoSignal) return null;
    throw e;
  }
}

/** Sends the video in pieces. False means it could not be started, so the caller sends it the plain way. */
export async function sendInPieces(path: string, body: Blob, contentType: string, onProgress: (part: number) => void, signal?: AbortSignal): Promise<boolean> {
  const url = await open(path, body.size, contentType, signal);
  if (!url) return false;
  let offset = 0;
  let failures = 0;
  while (offset < body.size) {
    const from = offset;
    const to = chunkEnd(from, body.size);
    try {
      const res = await ask({
        method: "PATCH", url, signal, body: body.slice(from, to),
        headers: { "Content-Type": "application/offset+octet-stream", "Upload-Offset": String(from) },
        sent: (bytes) => onProgress(Math.min(to, from + bytes) / body.size),
      });
      if (res.status !== SENT) {
        if (worthRetrying(res.status)) throw new NoSignal();
        throw new Error("The video didn't send. Trim it or try again later.");
      }
      offset = Number(res.header("Upload-Offset") ?? to);
      failures = 0;
      onProgress(offset / body.size);
    } catch (e) {
      const wait = BACKOFF_MS[failures];
      failures += 1;
      if (!(e instanceof NoSignal) || wait === undefined) throw e;
      await pause(wait);
      offset = (await reached(url, signal)) ?? offset;
    }
  }
  onProgress(1);
  return true;
}
