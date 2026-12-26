"use client";
import { useEffect, useRef } from "react";
import { spokenMark, updateWords } from "../../domain/ride-voice";
import type { Units } from "../../domain/ride-core";
import { say } from "./say";

/** Says distance, time and average speed each time another stretch is done. */
export function useSpokenUpdates(on: boolean, everyM: number, o: { distanceM: number; elapsedMs: number; avgMps: number }, units: Units) {
  const mark = spokenMark(o.distanceM, everyM);
  const said = useRef<number | null>(null);
  const words = useRef("");
  useEffect(() => { words.current = updateWords(o, units); });
  useEffect(() => {
    if (!on) { said.current = null; return; }
    if (said.current !== null && mark > said.current) say(words.current);
    said.current = mark;
  }, [on, mark]);
}

/** Says a line once each time it changes. */
export function useSayOnce(on: boolean, words: string | null) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (on && words && words !== last.current) say(words);
    last.current = words;
  }, [on, words]);
}
