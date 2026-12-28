"use client";
import qrcode from "qrcode-generator";
import { useMemo } from "react";
import { Button } from "@core/ui/button";

// QR codes made in the browser with qrcode-generator (MIT licence, Kazuhiko Arase). Nothing is sent anywhere.
// Text is encoded as UTF-8 so accents and symbols survive.
/** White border around the code, in squares, as the QR standard asks. */
const QUIET = 4;
const SIZE = 220;
/** Pixels per square in the downloaded picture. */
const CELL = 12;
const utf8 = (s: string) => Array.from(new TextEncoder().encode(s));

export function qrMatrix(text: string, level: "L" | "M" | "Q" = "M"): boolean[][] | null {
  if (!text) return null;
  const q = qrcode(0, level);
  const factory = qrcode as unknown as { stringToBytes: (s: string) => number[] };
  const original = factory.stringToBytes;
  factory.stringToBytes = utf8;
  try {
    q.addData(text, "Byte");
    q.make();
  } catch {
    return null; // too long for a QR code
  } finally {
    factory.stringToBytes = original;
  }
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
}

function pathFor(m: boolean[][]) {
  let d = "";
  m.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`; }));
  return d;
}

/** The code as an SVG (crisp on screen and on paper). */
export function QrSvg({ text, label, size = SIZE, level = "M" }: { text: string; label: string; size?: number; level?: "L" | "M" | "Q" }) {
  const m = useMemo(() => qrMatrix(text, level), [text, level]);
  if (!m) return <p role="alert" className="text-error">That&rsquo;s too much text for one QR code. Make it shorter.</p>;
  const n = m.length + 2 * QUIET;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n} ${n}`} width={size} height={size} shapeRendering="crispEdges" className="bg-white">
      <rect width={n} height={n} fill="#fff" />
      <path d={pathFor(m)} fill="#000" />
    </svg>
  );
}

/** Downloads the code as a PNG file. */
export function DownloadQr({ text, fileName, level = "M" }: { text: string; fileName: string; level?: "L" | "M" | "Q" }) {
  function download() {
    const m = qrMatrix(text, level);
    if (!m) return;
    const n = m.length + 2 * QUIET;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = n * CELL;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    m.forEach((row, y) => row.forEach((dark, x) => { if (dark) ctx.fillRect((x + QUIET) * CELL, (y + QUIET) * CELL, CELL, CELL); }));
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${fileName.replace(/[^a-z0-9-]+/gi, "-").toLowerCase() || "qr-code"}.png`;
    document.body.appendChild(a); a.click(); a.remove();
  }
  return <Button size="sm" icon="share" onClick={download} disabled={!text}>Download picture (PNG)</Button>;
}
