"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@core/ui";
import { refuse, without, type Waiting } from "../domain/waiting";
import { everyone, refresh, store } from "../hooks/kept";
import { keepScreens } from "../hooks/keep-screens";
import { isOldPage, useKept } from "../hooks/use-kept";
import { useSender, type Send } from "../hooks/use-sender";

const watchSignal = (tell: () => void) => {
  window.addEventListener("online", tell);
  window.addEventListener("offline", tell);
  return () => { window.removeEventListener("online", tell); window.removeEventListener("offline", tell); };
};
const useSignal = () => useSyncExternalStore(watchSignal, () => navigator.onLine, () => true);

function Refused({ w, onAgain }: { w: Waiting; onAgain: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-60"><span className="long-text block font-semibold">{w.label}</span><span className="long-text block text-[15px]">{w.no}</span></span>
      <Button size="sm" aria-label={`Try again: ${w.label}`} onClick={() => { store(refuse(everyone(), w.ref, undefined)); onAgain(); }}>Try again</Button>
      <Button size="sm" variant="ghost" aria-label={`Leave it out: ${w.label}`} onClick={() => store(without(everyone(), w.ref))}>Leave it out</Button>
    </li>
  );
}

/** On every barn screen: what this phone is holding, whether there is signal, and what couldn't be saved. Quiet when all is well. */
export function WaitingBar({ me, day, screens, send }: { me: string | null; day: string; screens: readonly string[]; send: Send }) {
  useEffect(() => { refresh({ me, pageDay: day }); }, [me, day]);
  useEffect(() => { keepScreens(screens); }, [screens]);
  const kept = useKept();
  const signal = useSignal();
  const { flush, sent } = useSender(send);
  const refused = kept.mine.filter((w) => w.no), waiting = kept.mine.length - refused.length;
  const words = [
    !signal && "No signal. Keep working: what you do here is kept on this phone and sends when you're back.",
    isOldPage(kept) && "This page was saved on an earlier day, so nothing shows as done yet. Tick today's work as you go.",
    signal && sent > 0 && !waiting && "Signal is back. What this phone kept is saved now.",
  ].filter((x): x is string => Boolean(x));
  return (
    <div className="print:hidden">
      <div role="status" className="grid gap-1 empty:hidden">
        {words.map((x) => <p key={x} className="mb-3 rounded-[12px] border border-line bg-soft px-4 py-3">{x}</p>)}
      </div>
      {waiting > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-card px-4 py-2">
          <p className="min-w-0 flex-1 basis-48 font-semibold" data-testid="barn-waiting"><span className="num">{waiting}</span> <span>waiting to send</span></p>
          {signal && <Button size="sm" onClick={() => void flush()}>Send now</Button>}
        </div>
      )}
      {refused.length > 0 && (
        <section aria-labelledby="refused-h" className="mb-3 grid gap-2 rounded-[12px] border border-line bg-card px-4 py-3">
          <h2 id="refused-h" className="text-[17px]">These didn&apos;t save</h2>
          <ul className="grid gap-3">{refused.map((w) => <Refused key={w.ref} w={w} onAgain={() => void flush()} />)}</ul>
        </section>
      )}
    </div>
  );
}
