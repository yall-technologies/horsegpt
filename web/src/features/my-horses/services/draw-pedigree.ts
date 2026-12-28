import "server-only";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import type { Ancestor } from "@/lib/registry";
import { CHART, INKS } from "../config/chart";
import { chartLayout, fitName } from "../domain/pedigree-chart";

type Chart = { name: string; byPath: Map<string, Ancestor>; depth: number; date: string; headers: Record<string, string> };

/** A pedigree as one picture, to download or to show on the owner's own website. */
export function drawPedigree({ name, byPath, depth, date, headers }: Chart): ImageResponse {
  const { width, height, boxes } = chartLayout(depth);
  const text = (words: string, style: Record<string, string | number>) => createElement("div", { style: { position: "absolute", display: "flex", whiteSpace: "nowrap", overflow: "hidden", ...style } }, words);
  const foot = { top: height - CHART.margin - CHART.footer / 2, fontSize: CHART.footerFont, color: INKS.muted };
  const cells = boxes.map(({ path, x, y, w, h }) => {
    const found = byPath.get(path)?.ancestor_name;
    return createElement("div", { key: path, style: {
      position: "absolute", left: x, top: y, width: w, height: h, display: "flex", alignItems: "center", overflow: "hidden",
      padding: `0 ${CHART.pad}px`, background: INKS.card, border: `${CHART.border}px solid ${INKS.line}`, borderRadius: CHART.radius, fontSize: CHART.font, color: found ? INKS.ink : INKS.muted,
    } }, createElement("div", { style: {
      display: "block", lineHeight: CHART.lineHeight, lineClamp: Math.max(1, Math.floor((h - 2 * CHART.border) / (CHART.font * CHART.lineHeight))),
    } }, found ?? "Not on file"));
  });
  return new ImageResponse(
    createElement("div", { style: { width: "100%", height: "100%", display: "flex", position: "relative", background: INKS.cream } },
      text(fitName(`Pedigree of ${name}`, Math.min(width - 2 * CHART.margin, CHART.titleMost * CHART.titleFont * CHART.letter), CHART.titleFont), { left: CHART.margin, top: CHART.margin, fontSize: CHART.titleFont, color: INKS.ink }),
      ...cells,
      text("HorseGPT", { ...foot, left: CHART.margin, color: INKS.teal }),
      text(date, { ...foot, right: CHART.margin })),
    { width, height, headers },
  );
}
