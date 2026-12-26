import { haversine } from "./track-math.ts";

export type LinePoint = [number, number];
export type HiddenZone = { lat: number; lng: number; m: number } | null;

export const inZone = (p: readonly [number, number, ...number[]], zone: HiddenZone) => !!zone && haversine([zone.lng, zone.lat], [p[0], p[1]]) <= zone.m;

/** The line without the points inside the rider's hidden zone. */
export const cutZone = <P extends readonly [number, number, ...number[]]>(line: readonly P[], zone: HiddenZone): P[] => line.filter((p) => !inZone(p, zone));

export const lineLength = (line: readonly (readonly [number, number, ...number[]])[]) =>
  line.reduce((s, p, i) => (i ? s + haversine([line[i - 1]![0], line[i - 1]![1]], [p[0], p[1]]) : 0), 0);
