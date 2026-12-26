import { CHART } from "../config/chart.ts";
import { generation } from "./pedigree.ts";

export type Box = { path: string; x: number; y: number; w: number; h: number };
export type Layout = { width: number; height: number; boxes: Box[] };

/** Where each ancestor sits: one column for each generation, the sire above the dam. */
export function chartLayout(depth: number): Layout {
  const area = Math.max(CHART.least - CHART.header - CHART.footer - 2 * CHART.margin, 2 ** depth * CHART.row);
  const width = 2 * CHART.margin + depth * CHART.column + (depth - 1) * CHART.columnGap;
  const boxes = Array.from({ length: depth }, (_, i) => i).flatMap((column) => generation(column + 1).map((path, i) => {
    const slot = area / 2 ** (column + 1);
    const h = Math.min(CHART.tallest, slot - CHART.rowGap);
    return { path, x: CHART.margin + column * (CHART.column + CHART.columnGap), y: CHART.margin + CHART.header + i * slot + (slot - h) / 2, w: CHART.column, h };
  }));
  return { width, height: area + CHART.header + CHART.footer + 2 * CHART.margin, boxes };
}

/** A name cut to what fits its box, ending in an ellipsis. */
export function fitName(name: string, width: number, font: number): string {
  const most = Math.max(1, Math.floor(width / (font * CHART.letter)));
  const letters = Array.from(name);
  return letters.length <= most ? name : `${letters.slice(0, most - 1).join("").trimEnd()}…`;
}
