"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NEAR_BOTTOM_PX } from "../config/ui";

const box = () => document.getElementById("main");
const fromEnd = (b: HTMLElement) => b.scrollHeight - b.scrollTop - b.clientHeight;

/** Opens a chat at its newest message, follows new ones when the reader is already there, and holds the place when older ones load above. */
export function useScroll(firstId: string | undefined, lastId: string | undefined, mineLast: boolean, hold: boolean) {
  const seen = useRef<{ first?: string; last?: string; height: number }>({ height: 0 });
  const [below, setBelow] = useState(false);
  const atEnd = useRef(!hold);
  const toEnd = useCallback(() => { const b = box(); if (b) b.scrollTop = b.scrollHeight; atEnd.current = true; setBelow(false); }, []);

  useLayoutEffect(() => {
    const b = box();
    if (!b) return;
    const was = seen.current;
    const opened = was.last === undefined;
    if (hold) { seen.current = { first: firstId, last: lastId, height: b.scrollHeight }; return; }
    if (opened) toEnd();
    else if (was.first !== firstId && was.last === lastId) b.scrollTop += b.scrollHeight - was.height;
    else if (was.last !== lastId) {
      if (mineLast || fromEnd(b) - (b.scrollHeight - was.height) < NEAR_BOTTOM_PX) toEnd(); else setBelow(true);
    }
    seen.current = { first: firstId, last: lastId, height: b.scrollHeight };
  }, [firstId, lastId, mineLast, hold, toEnd]);

  useEffect(() => {
    const b = box();
    if (!b) return;
    const look = () => { atEnd.current = fromEnd(b) < NEAR_BOTTOM_PX; if (atEnd.current) setBelow(false); };
    b.addEventListener("scroll", look, { passive: true });
    // A picture, a day line or a note that shows a moment later makes the chat longer: whoever was at the newest message stays there.
    const grown = new ResizeObserver(() => { if (atEnd.current && !hold) toEnd(); });
    for (const part of [b, ...b.children]) grown.observe(part);
    return () => { b.removeEventListener("scroll", look); grown.disconnect(); };
  }, [hold, toEnd]);
  return { below, toEnd };
}
