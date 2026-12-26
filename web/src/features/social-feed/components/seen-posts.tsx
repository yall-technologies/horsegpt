"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { sendSeen } from "../domain/send-seen";

const LOOKED_MS = 1000;
const SEND_MS = 4000;
const HALF = 0.5;

/** Notes which posts were on the screen for a moment, so what a member already saw moves down in For you. */
export function SeenPosts({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new Set<string>(), waiting = new Set<string>(), timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const flush = () => { if (waiting.size) { sendSeen({ posts: [...waiting] }); waiting.clear(); } };
    const look = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.post;
        if (!id || seen.has(id)) continue;
        if (e.isIntersecting) timers.set(e.target, setTimeout(() => { seen.add(id); waiting.add(id); }, LOOKED_MS));
        else clearTimeout(timers.get(e.target));
      }
    }, { threshold: HALF });
    box.current?.querySelectorAll("[data-post]").forEach((el) => look.observe(el));
    const every = setInterval(flush, SEND_MS);
    return () => { look.disconnect(); clearInterval(every); timers.forEach(clearTimeout); flush(); };
  }, [children]);
  return <div ref={box} className="grid grid-cols-[minmax(0,1fr)]">{children}</div>;
}
