"use client";
import { useState } from "react";
import { useUploader } from "./use-uploader";
import { stickerCaptionAction } from "../actions/sticker-caption-action";
import { CAPTION_MAX } from "../domain/ai-chat";

// Make a sticker from my photo: a round cut-out with a short caption, drawn on the phone (the photo never goes to the
// AI; only the words I type do, for "Suggest a caption"). It is sent as a photo in this chat.
const SIZE = 512;
const HALF = SIZE / 2;
const RING = 12;
const FONT_PX = 56;
const CAPTION_LIFT = 40;
const STROKE = 10;
const INK = "#14201F";
const PAPER = "#FFFFFF";
const GOLD = "#F2C14E";

async function draw(file: File, caption: string): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE; canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This phone can't make stickers.");
  const side = Math.min(bmp.width, bmp.height);
  ctx.save();
  ctx.beginPath(); ctx.arc(HALF, HALF, HALF - RING, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  ctx.restore();
  bmp.close();
  ctx.lineWidth = RING; ctx.strokeStyle = GOLD;
  ctx.beginPath(); ctx.arc(HALF, HALF, HALF - RING / 2, 0, Math.PI * 2); ctx.stroke();
  if (caption) {
    ctx.font = `800 ${FONT_PX}px Inter, sans-serif`; ctx.textAlign = "center";
    ctx.lineWidth = STROKE; ctx.strokeStyle = PAPER; ctx.fillStyle = INK;
    ctx.strokeText(caption, HALF, SIZE - CAPTION_LIFT, SIZE - RING * 2); ctx.fillText(caption, HALF, SIZE - CAPTION_LIFT, SIZE - RING * 2);
  }
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The sticker couldn't be made."))), "image/png"));
}

export function StickerMaker({ threadId, fileMb }: { threadId: string; fileMb: number }) {
  const up = useUploader(threadId, fileMb);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [about, setAbout] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  async function suggest() {
    const r = await stickerCaptionAction(threadId, about);
    if (r.caption) setCaption(r.caption); else setNote(r.error ?? null);
  }
  async function send() {
    if (!file) return;
    setSent(await up.run(async () => [{ kind: "photo", path: await up.put(await draw(file, caption), "sticker.png"), name: "Sticker", alt: caption || "Photo sticker" }]));
  }
  return (
    <div className="grid gap-3">
      <label className="grid gap-1 font-semibold">Photo<input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="input font-normal" /></label>
      <label className="grid gap-1 font-semibold">What&rsquo;s in it (for a caption idea)<input value={about} onChange={(e) => setAbout(e.target.value)} className="input font-normal" placeholder="My mare rolling in the mud" /></label>
      <button type="button" onClick={suggest} className="btn btn-secondary min-h-11 justify-self-start">Suggest a caption</button>
      <label className="grid gap-1 font-semibold">Caption<input value={caption} maxLength={CAPTION_MAX} onChange={(e) => setCaption(e.target.value)} className="input font-normal" /></label>
      {note && <p role="status">{note}</p>}
      {up.error && <p role="alert">{up.error}</p>}
      {sent && <p role="status">Sent to the chat.</p>}
      <button type="button" disabled={!file || up.busy} onClick={send} className="btn btn-primary min-h-12 justify-self-start">{up.busy ? "Sending…" : "Send sticker"}</button>
    </div>
  );
}
