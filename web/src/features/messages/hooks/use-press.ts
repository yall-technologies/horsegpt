"use client";
import { useRef } from "react";
import { LONG_PRESS_MS } from "../config/ui";

/** Press and hold on a phone. Moving the finger to scroll cancels it. */
export function usePress(run: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => clearTimeout(timer.current);
  return { onTouchStart: () => { stop(); timer.current = setTimeout(run, LONG_PRESS_MS); }, onTouchMove: stop, onTouchEnd: stop, onTouchCancel: stop };
}
