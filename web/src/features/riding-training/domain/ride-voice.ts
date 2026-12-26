import { MS_PER_MINUTE } from "../../../core/config/units.ts";
import { distWords, speedWords, type Units } from "./ride-words.ts";

export type RideCommand = "start" | "pause" | "resume" | "finish";
const RIDE = "(ride|timer|tracking|track|paseo|viaje|recorrido|cronometro)";
const the = "( the| my| this| el| la| mi)?";
// Ending or starting needs the word "ride" (or timer), so talking to the horse can't do it.
const COMMANDS: readonly [RideCommand, RegExp][] = [
  ["finish", new RegExp(`\\b(finish|stop|end|terminar|termina|parar|para)${the} ${RIDE}\\b`)],
  ["pause", /\b(pause|pausa|pausar)\b/],
  ["resume", /\b(resume|keep going|ride on|continuar|continua|seguir|sigue)\b/],
  ["start", new RegExp(`\\b(start|begin|empezar|empieza|iniciar|inicia)${the} ${RIDE}\\b`)],
];

/** What the rider asked for, or null when it wasn't a command. */
export function commandOf(heard: string): RideCommand | null {
  const words = heard.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ");
  return COMMANDS.find(([, re]) => re.test(words))?.[0] ?? null;
}

const minutes = (ms: number) => {
  const m = Math.max(1, Math.round(ms / MS_PER_MINUTE));
  return `${m} ${m === 1 ? "minute" : "minutes"}`;
};
const aloud = (s: string) => s.replace(/\bmi\b/, "miles").replace(/\bkm\/h\b/, "kilometers an hour").replace(/\bmph\b/, "miles an hour").replace(/\bkm\b/, "kilometers").replace(/\bft\b/, "feet").replace(/\bm\b/, "meters");

export const updateWords = (o: { distanceM: number; elapsedMs: number; avgMps: number }, units: Units) =>
  `${aloud(distWords(o.distanceM, units))}. ${minutes(o.elapsedMs)}. Average ${aloud(speedWords(o.avgMps, units))}.`;

/** How many whole stretches have been ridden: a new one means it's time to speak. */
export const spokenMark = (distanceM: number, everyM: number) => (everyM > 0 ? Math.floor(distanceM / everyM) : 0);
