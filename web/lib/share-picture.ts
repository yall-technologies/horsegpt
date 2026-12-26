import { ImageResponse } from "next/og";
import { createElement } from "react";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const CACHE_SECONDS = 300;
const TEAL = "#0B6E66";
const CREAM = "#F8F4EA";
const INK = "#095751";
const MUTED = "#45504E";

/** The wide picture shown for a shared page: a title, one line about it, and a small line under that. */
export function sharePicture({ title, line, sub }: { title: string; line: string; sub: string }): ImageResponse {
  return new ImageResponse(
    createElement("div", {
      style: {
        width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center",
        background: CREAM, padding: "72px",
      },
    },
    createElement("div", { style: { display: "flex", fontSize: 64, color: INK } }, title),
    createElement("div", { style: { display: "flex", marginTop: 24, fontSize: 32, color: TEAL } }, line),
    createElement("div", { style: { display: "flex", marginTop: 16, fontSize: 24, color: MUTED } }, sub)),
    { width: OG_WIDTH, height: OG_HEIGHT, headers: { "cache-control": `public, max-age=${CACHE_SECONDS}` } },
  );
}
