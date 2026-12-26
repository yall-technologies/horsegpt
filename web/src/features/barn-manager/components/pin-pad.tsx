"use client";
import { useEffect, useState, useTransition } from "react";
import { cx } from "@core/ui/cx";
import { tabletClock, type TabletTold } from "../actions/tablet";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const LONGEST = 8;
const SHORTEST = 4;
const SHOWN_MS = 6000;
const KEY = "min-h-20 rounded-[16px] border-[1.5px] border-line bg-card text-[32px] font-bold hover:bg-soft disabled:opacity-50";

/** Big number keys for gloves and dusty screens. Works with a keyboard too. */
export function PinPad({ barn }: { barn: string }) {
  const [pin, setPin] = useState("");
  const [told, setTold] = useState<TabletTold | null>(null);
  const [busy, start] = useTransition();
  const add = (n: string) => { setTold(null); setPin((p) => (p + n).slice(0, LONGEST)); };
  const go = () => start(async () => { const r = await tabletClock(barn, pin).catch((): TabletTold => ({ tone: "error", words: "No signal. Nothing was saved: try again." })); setPin(""); setTold(r); });
  useEffect(() => { if (!told) return; const t = setTimeout(() => setTold(null), SHOWN_MS); return () => clearTimeout(t); }, [told]);
  return (
    <form className="mx-auto grid w-full max-w-sm gap-4" onSubmit={(e) => { e.preventDefault(); if (pin.length >= SHORTEST) go(); }}>
      <label htmlFor="tab-pin" className="text-center text-[22px] font-semibold">Type your PIN</label>
      <input id="tab-pin" type="password" inputMode="none" autoComplete="off" value={pin} maxLength={LONGEST} onChange={(e) => { setTold(null); setPin(e.target.value.replace(/\D/g, "")); }} className="min-h-16 w-full rounded-[16px] border-[1.5px] border-line bg-card text-center text-[32px] tracking-[0.4em]" />
      <p role="status" className={cx("min-h-14 text-center text-[20px] font-semibold", told?.tone === "ok" ? "text-ok" : "text-error")}>{busy ? "" : told?.words}</p>
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((k) => <button key={k} type="button" className={KEY} disabled={busy} onClick={() => add(k)}>{k}</button>)}
        <button type="button" className={cx(KEY, "text-[18px]")} disabled={busy || !pin} onClick={() => setPin("")}>Clear</button>
        <button type="button" className={KEY} disabled={busy} onClick={() => add("0")}>0</button>
        <button type="submit" className="min-h-20 rounded-[16px] border-[1.5px] border-teal bg-teal text-[20px] font-bold text-white disabled:opacity-50" disabled={busy || pin.length < SHORTEST}>{busy ? "..." : "OK"}</button>
      </div>
    </form>
  );
}
