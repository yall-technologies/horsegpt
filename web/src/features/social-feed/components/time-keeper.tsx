"use client";
import { useEffect, useState } from "react";
import { Button } from "@core/ui/button";
import { sendOpenTime } from "../domain/send-seen";

const EVERY_MS = 60_000, SECONDS = 60, MINUTE = 60;

/** Counts minutes with the feed on the screen, and says so when it is time for the break this member asked for. */
export function TimeKeeper({ breakAfter, already }: { breakAfter: number; already: number }) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    let spent = already;
    const every = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const was = spent;
      spent += SECONDS;
      sendOpenTime(SECONDS);
      if (breakAfter && Math.floor(spent / (breakAfter * MINUTE)) > Math.floor(was / (breakAfter * MINUTE))) setDue(true);
    }, EVERY_MS);
    return () => clearInterval(every);
  }, [breakAfter, already]);
  if (!due) return null;
  return <div role="status" className="flex flex-wrap items-center gap-3 rounded-[14px] border border-gold-line bg-gold-soft p-4"><p className="min-w-0 flex-1 basis-48 font-semibold">Time for the break you asked for. Go see your horse.</p><Button size="sm" onClick={() => setDue(false)}>Keep going</Button></div>;
}
