"use client";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bidAction } from "@/app/(app)/event-auctions/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { dollars, parseDollars, timeLeft } from "@/lib/auction";

type Live = { highBidCents: number | null; bidCount: number; endsAt: string; minNext: number; youHigh: boolean; phase: "upcoming" | "open" | "ended" | "cancelled";
  history: { amount_cents: number; created_at: string; bidder_label: string; is_me: boolean }[] };

// The bid box: current high bid, time left (ticks every second), quick-bid buttons and a custom amount.
// A bid shows as "Placing…" at once; the database has the last word. Checks for newer bids every 4 seconds while open.
export function BidPanel({ lotId, start, increment, reserveCents, isSeller }: {
  lotId: string; start: Live; increment: number; reserveCents: number | null; isSeller: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [live, setLive] = useState(start);
  const [now, setNow] = useState(() => Date.now());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [pending, run] = useTransition();
  const wasHigh = useRef(start.youHigh);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (live.phase !== "open" && live.phase !== "upcoming") return;
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/event-auctions/${lotId}`, { cache: "no-store" });
        if (!res.ok || stop) return;
        const next = (await res.json()) as Live;
        if (wasHigh.current && !next.youHigh && next.phase === "open") setMsg({ ok: false, text: `You've been outbid. The high bid is now ${dollars(next.highBidCents)}.` });
        wasHigh.current = next.youHigh;
        setLive(next);
        if (next.phase === "ended") router.refresh();
      } catch { /* offline: try again next tick */ }
    };
    const t = setInterval(tick, 4000);
    return () => { stop = true; clearInterval(t); };
  }, [lotId, live.phase, router]);

  const endsIn = timeLeft(live.endsAt, new Date(now));
  const open = live.phase === "open" && Date.parse(live.endsAt) > now;
  useEffect(() => { if (live.phase === "open" && Date.parse(live.endsAt) <= now) { const t = setTimeout(() => router.refresh(), 1500); return () => clearTimeout(t); } }, [now, live, router]);
  const quick = [live.minNext, live.minNext + increment, live.minNext + 2 * increment];
  const reserveMet = reserveCents == null || (live.highBidCents != null && live.highBidCents >= reserveCents);

  const place = (cents: number) => run(async () => {
    setMsg({ ok: true, text: `Placing your ${dollars(cents)} bid…` });
    let r: Awaited<ReturnType<typeof bidAction>>;
    try { r = await bidAction(lotId, cents); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Your bid wasn't placed: try again." }; }
    if (r.ok) {
      wasHigh.current = true;
      setLive((l) => ({ ...l, highBidCents: r.ok ? r.highBidCents : l.highBidCents, endsAt: r.ok ? r.endsAt : l.endsAt, bidCount: r.ok ? r.bidCount : l.bidCount,
        youHigh: true, minNext: (r.ok ? r.highBidCents : 0) + increment,
        history: [{ amount_cents: cents, created_at: new Date().toISOString(), bidder_label: "You", is_me: true }, ...l.history] }));
      setAmount("");
    }
    setMsg({ ok: r.ok, text: r.message });
  });

  return (
    <section aria-labelledby={`${id}-h`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id={`${id}-h`} className="sr-only">Bidding</h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[12px] bg-side px-3 py-2.5">
          <p className="text-[14px] text-muted">{live.highBidCents == null ? "Starting bid" : "High bid"}</p>
          <p className="text-[26px] font-bold num leading-tight" aria-live="polite">{dollars(live.highBidCents ?? live.minNext)}</p>
          <p className="text-[14px] text-muted">{live.bidCount} {live.bidCount === 1 ? "bid" : "bids"}</p>
        </div>
        <div className="rounded-[12px] bg-side px-3 py-2.5">
          <p className="text-[14px] text-muted">{live.phase === "upcoming" ? "Opens" : open ? "Ends in" : "Bidding"}</p>
          <p className="text-[26px] font-bold num leading-tight">{live.phase === "upcoming" ? "Soon" : open ? endsIn : "Closed"}</p>
          <p className="text-[14px] text-muted">{new Date(live.endsAt).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {reserveCents != null && <Badge tone={reserveMet ? "ok" : "warn"}>{reserveMet ? "Reserve met" : "Reserve not met yet"}</Badge>}
        {live.youHigh && <Badge tone="teal"><Icon name="check" size={15} />You&apos;re the high bidder</Badge>}
      </div>
      {open && !isSeller && (
        <>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Quick bids">
            {quick.map((c) => (
              <Button key={c} variant={c === live.minNext ? "primary" : "secondary"} onClick={() => place(c)} disabled={pending || live.youHigh} className="px-2">
                {dollars(c)}<span className="sr-only">: bid this amount</span>
              </Button>
            ))}
          </div>
          <form className="grid gap-1.5" onSubmit={(e) => {
            e.preventDefault();
            const c = parseDollars(amount);
            if (c == null) return setMsg({ ok: false, text: "Type a dollar amount, like 2,500." });
            place(c);
          }}>
            <label htmlFor={`${id}-a`} className="font-semibold">Your bid</label>
            <div className="flex gap-2">
              <input id={`${id}-a`} className="input min-h-14 min-w-0 flex-1 md:min-h-12" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
                placeholder={`${dollars(live.minNext)} or more`} aria-describedby={`${id}-a-hint`} autoComplete="off" />
              <Button type="submit" variant="primary" disabled={pending || live.youHigh}>{pending ? "Placing…" : "Place bid"}</Button>
            </div>
            <p className="text-[14px] text-muted" id={`${id}-a-hint`}>Lowest bid now: {dollars(live.minNext)}. Bids go up by at least {dollars(increment)}.</p>
          </form>
        </>
      )}
      {isSeller && open && <p className="text-[15.5px]">This is your lot, so you can&apos;t bid on it. You&apos;ll get a notice when bidding ends.</p>}
      <p role="status" aria-live="polite" className={msg ? (msg.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2" : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2") : "sr-only"}>
        {msg?.text ?? ""}
      </p>
      <p className="text-[14px] text-muted">A bid in the last minutes adds time, so no one wins by sniping. No payment is taken in HorseGPT: the winner and the seller settle up themselves.</p>
      {live.history.length > 0 && (
        <details className="rounded-[12px] border border-line px-4 py-1">
          <summary className="min-h-12 cursor-pointer content-center font-semibold">Bid history ({live.bidCount})</summary>
          <ol className="grid gap-1 pb-3">
            {live.history.map((b, i) => (
              <li key={`${b.created_at}-${i}`} className="flex justify-between gap-3 text-[15px]">
                <span>{b.is_me ? "You" : b.bidder_label}</span>
                <span className="num font-semibold">{dollars(b.amount_cents)}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
