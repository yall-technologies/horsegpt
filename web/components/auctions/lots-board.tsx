"use client";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { bidAction, holdCardAction, refreshLots, type BidState } from "@/app/(app)/auctions/actions";
import type { CardHold, Lot } from "@/lib/data/auctions";
import { NO_PAYMENT_TEXT, countdown, inSnipeWindow, isOpen, nextMinimum, overtimeText, standingOf } from "@/lib/sales/auction";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { Photo } from "@core/ui";
import { useAuctionLive, type LotChange } from "./use-auction-live";

const usd = (c: number | null) => (c == null ? "–" : (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const dollars = (c: number) => String(Math.round(c / 100));

const POLL_MS = 5000;

// The lots of one online sale. Countdowns tick every second on the phone. A new price arrives the moment it is bid; the page
// also asks every 5 seconds while it is open and visible, in case the live line drops, and right after a bid. Bidding opens a confirm sheet.
export function LotsBoard({ auctionId, initial, canBid, whyNot, serverNow, openLot = null, presetBid = null, presetTop = null, cardHold = null, holdMissed = false, overtime, deals }: {
  auctionId: string; initial: Lot[]; canBid: boolean; whyNot: string | null; serverNow: number; openLot?: number | null; presetBid?: string | null; presetTop?: string | null; cardHold?: CardHold | null; holdMissed?: boolean; overtime: number; deals: Record<string, string>;
}) {
  const [lots, setLots] = useState(initial);
  const [skew] = useState(() => serverNow - Date.now()); // trust the server clock for countdowns
  const [now, setNow] = useState(serverNow);
  const [stale, setStale] = useState(false);
  // /auctions/<id>?lot=12&bid=8000 opens lot 12's confirm sheet with the amount filled in.
  const [bidding, setBidding] = useState<Lot | null>(() => {
    const l = openLot != null ? initial.find((x) => x.lot_no === openLot) : null;
    return l && canBid && l.status === "open" ? l : null;
  });
  const [preset, setPreset] = useState<string | null>(presetBid);
  const [presetMax, setPresetMax] = useState(presetTop ?? "");
  const [hold, setHold] = useState(cardHold);
  const anyOpen = lots.some((l) => l.status === "open");

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);

  useEffect(() => {
    if (!anyOpen) return;
    let busy = false;
    const pull = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const r = await refreshLots(auctionId);
        if (r.ok) { setLots(r.lots); setStale(false); } else setStale(true);
      } catch { setStale(true); } finally { busy = false; }
    };
    const t = setInterval(pull, POLL_MS);
    document.addEventListener("visibilitychange", pull);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", pull); };
  }, [auctionId, anyOpen]);

  const afterBid = async () => {
    const r = await refreshLots(auctionId);
    if (r.ok) setLots(r.lots);
  };

  // The change itself shows at once; who leads is only known to this member's own request, so that follows.
  useAuctionLive(auctionId, anyOpen, (c: LotChange) => {
    setLots((all) => all.map((l) => (l.lot_id === c.lot_id && c.bid_count >= l.bid_count ? { ...l, ...c } : l)));
    void afterBid();
  });

  return (
    <>
      {stale && <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">Lost touch with the sale for a moment. Prices may be a few seconds old; it keeps trying.</p>}
      <ol className="grid gap-3 md:grid-cols-2" aria-label="Lots">
        {lots.map((l) => <LotCard key={l.lot_id} lot={l} now={now} overtime={overtime} deal={deals[l.lot_id] ?? null} canBid={canBid} whyNot={whyNot} onBid={() => setBidding(l)} />)}
      </ol>
      <BidSheet overtime={overtime} lot={bidding ? lots.find((l) => l.lot_id === bidding.lot_id) ?? bidding : null} now={now} preset={preset} presetMax={presetMax} holdMissed={holdMissed} auctionId={auctionId} hold={hold}
        onHold={(held) => setHold((h) => (h ? { ...h, held } : h))} onClose={() => { setBidding(null); setPreset(null); setPresetMax(""); }} onDone={afterBid} />
    </>
  );
}

function LotCard({ lot: l, now, canBid, whyNot, onBid, overtime, deal }: { overtime: number; deal: string | null; lot: Lot; now: number; canBid: boolean; whyNot: string | null; onBid: () => void }) {
  const open = isOpen(l, now);
  const standing = standingOf(l);
  const snipe = open && overtime > 0 && inSnipeWindow(l.ends_at, now, overtime * 1000);
  const min = nextMinimum(l);
  const ended = !open;
  return (
    <li className={cx("grid content-start gap-3 rounded-[16px] border bg-card p-4", standing === "outbid" && open ? "border-error" : standing === "winning" ? "border-ok" : "border-line")}>
      <div className="flex gap-3">
        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-[12px] border border-line bg-soft">
          {l.photo_url ? <Photo src={l.photo_url} alt={`Photo of lot ${l.lot_no}`} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-muted"><Icon name="horse" size={30} /></span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-muted">Lot {l.lot_no}</p>
          <h3 className="text-[17px] long-text">{l.listing_id ? <Link href={`/market/${l.listing_id}`}>{l.title}</Link> : l.title}</h3>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[14px] text-muted">{l.bid_count ? "Current bid" : "Opening bid"}</p>
          <p className="text-[26px] font-bold leading-none tracking-[-0.02em] num">{usd(l.bid_count ? l.current_cents : l.opening_cents)}</p>
          <p className="mt-1 text-[14.5px] text-muted num">{l.bid_count} {l.bid_count === 1 ? "bid" : "bids"}</p>
        </div>
        <div className="text-right">
          <p className="text-[14px] text-muted">{ended ? "Bidding" : "Closes in"}</p>
          <p role="timer" aria-live="off" className={cx("text-[20px] font-bold num", snipe && "text-error")}>{ended ? "Closed" : countdown(l.ends_at, now)}</p>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5">
        {standing === "winning" && <Badge tone="ok"><Icon name="check" size={16} />{ended ? "You won" : "You're winning"}</Badge>}
        {standing === "outbid" && <Badge tone="danger"><Icon name="alert" size={16} />{ended ? "You didn't win" : "Outbid"}</Badge>}
        {l.has_reserve ? <Badge tone={l.reserve_met ? "ok" : "neutral"}>{l.reserve_met ? "Reserve met" : "Reserve not met"}</Badge> : <Badge>No reserve</Badge>}
        {l.your_max_cents != null && standing === "winning" && open && <Badge tone="teal">Your top bid {usd(l.your_max_cents)}</Badge>}
        {ended && l.status === "sold" && <Badge tone="ok">Sold {usd(l.current_cents)}</Badge>}
        {ended && l.status === "passed" && <Badge>Passed</Badge>}
        {l.status === "withdrawn" && <Badge>Withdrawn</Badge>}
      </p>
      {snipe && <p className="text-[14.5px] font-semibold">{overtimeText(overtime)}</p>}
      {ended && l.status === "sold" && (deal ? <Link href={`/market/deals/${deal}`} className="inline-flex min-h-11 items-center font-semibold underline">Open your deal</Link>
        : l.you_lead ? <Link href="/market/offers" className="inline-flex min-h-11 items-center font-semibold underline">See your offers and deals</Link> : null)}
      {open && (canBid ? (
        <Button variant={standing === "outbid" ? "primary" : standing === "winning" ? "secondary" : "primary"} onClick={onBid} aria-haspopup="dialog" className="w-full">
          Bid {usd(min)}<span className="sr-only"> on lot {l.lot_no}</span>
        </Button>
      ) : whyNot ? <p className="text-[15px] text-muted">{whyNot}</p> : null)}
    </li>
  );
}

function BidSheet({ overtime, lot, now, preset, presetMax, holdMissed, auctionId, hold, onHold, onClose, onDone }: {
  overtime: number; lot: Lot | null; now: number; preset: string | null; presetMax: string; holdMissed: boolean; auctionId: string; hold: CardHold | null; onHold: (held: boolean) => void; onClose: () => void; onDone: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [max, setMax] = useState(presetMax);
  const needsHold = hold != null && !hold.held;
  const [result, setResult] = useState<BidState>(holdMissed ? { ok: false, message: "Your card wasn't held, so nothing was bid. Try again or use another card." } : null);
  const [pending, start] = useTransition();
  const lotId = lot?.lot_id ?? null;
  const min = lot ? nextMinimum(lot) : 0;

  useEffect(() => {
    const d = ref.current;
    if (lotId && d && !d.open) d.showModal();
  }, [lotId]);
  // The amount starts at the lowest bid the lot takes now (and follows it) until the member types their own.
  const amount = typed ?? (preset && Number(preset) * 100 >= min ? preset : min ? dollars(min) : "");

  const close = () => { ref.current?.close(); };
  const submit = () => start(async () => {
    if (!lot) return;
    const r = await bidAction(lot.lot_id, amount, max, min);
    setResult(r);
    if (r?.needsHold) onHold(false);
    if (r?.ok) { setMax(""); await onDone(); }
  });
  const holdCard = () => start(async () => {
    if (!lot) return;
    const r = await holdCardAction(auctionId, lot.lot_no, amount, max);
    if (r.url) { window.location.assign(r.url); return; }
    if (r.held) onHold(true);
    setResult(r.message ? { ok: false, message: r.message } : null);
  });
  const open = lot ? isOpen(lot, now) : false;
  const cents = Math.round(Number(String(amount).replace(/[$,\s]/g, "")) * 100);

  return (
    <dialog ref={ref} aria-labelledby={`${id}-t`} onClose={() => { setTyped(null); setMax(""); setResult(null); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) close(); }}
      className={cx("m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40",
        "md:m-auto md:max-h-[86dvh] md:w-[560px] md:rounded-[20px]")}>
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-card px-4 py-2 md:px-6">
        <h2 id={`${id}-t`} className="min-w-0 flex-1 truncate">{lot ? `Bid on lot ${lot.lot_no}` : "Bid"}</h2>
        <button type="button" onClick={close} aria-label="Close" className="grid h-12 w-12 place-items-center rounded-[10px] hover:bg-soft"><Icon name="close" size={22} /></button>
      </div>
      {lot && (
        <div className="grid gap-4 p-4 pb-8 md:p-6">
          <div>
            <p className="font-semibold long-text">{lot.title}</p>
            <p className="text-[15px] text-muted num">{lot.bid_count ? `Current bid ${usd(lot.current_cents)}` : `Opening bid ${usd(lot.opening_cents)}`} · closes in {countdown(lot.ends_at, now)}</p>
          </div>
          {result?.ok ? (() => {
            const lead = result.result?.you_lead ?? lot.you_lead;
            const current = Math.max(result.result?.current_cents ?? 0, lot.current_cents ?? 0);
            return (
            <div className="grid gap-3">
              <p role="status" className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2.5 font-semibold", lead ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft")}>
                <Icon name={lead ? "check" : "alert"} className={cx("mt-0.5 shrink-0", lead ? "text-ok" : "text-error")} />
                {lead ? `Bid placed. You're winning at ${usd(current)}.` : `Bid placed, but another bidder's top bid is higher. You've been outbid at ${usd(current)}.`}
              </p>
              <div className="flex flex-wrap gap-2">
                {!lead && open && <Button variant="primary" onClick={() => { setResult(null); setTyped(null); }}>Bid again</Button>}
                <Button variant={lead || !open ? "primary" : "secondary"} onClick={close}>Done</Button>
              </div>
            </div>
            );
          })() : (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (needsHold) holdCard(); else submit(); }}>
              <div className="field">
                <label htmlFor={`${id}-a`}>Your bid in dollars</label>
                <input id={`${id}-a`} className="input min-h-14 text-[18px] num md:min-h-12" inputMode="decimal" autoComplete="off" value={amount}
                  onChange={(e) => setTyped(e.target.value)} aria-describedby={`${id}-a-hint`} required />
                <p className="hint" id={`${id}-a-hint`}>Lowest bid now: {usd(min)}. Bids go up by {usd(lot.increment_cents)}.</p>
              </div>
              <div className="field">
                <label htmlFor={`${id}-m`}>Top bid (optional)</label>
                <input id={`${id}-m`} className="input min-h-14 text-[18px] num md:min-h-12" inputMode="decimal" autoComplete="off" value={max}
                  onChange={(e) => setMax(e.target.value)} aria-describedby={`${id}-m-hint`} placeholder="Leave empty to bid once" />
                <p className="hint" id={`${id}-m-hint`}>We raise your bid for you, one step at a time, only when someone outbids you, up to this amount. Nobody else sees it.</p>
              </div>
              <div className="grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2.5 text-[15px]">
                <p className="font-semibold">This is a binding offer.</p>
                <p>If you win, you agree to buy this horse at your winning bid under the sale&apos;s terms. {NO_PAYMENT_TEXT}</p>
                {overtime > 0 && <p>{overtimeText(overtime)}</p>}
              </div>
              {needsHold && (
                <div className="grid gap-1 rounded-[12px] border border-line bg-soft px-3 py-2.5 text-[15px]">
                  <p className="font-semibold">First, a {usd(hold.cents)} hold on your card.</p>
                  <p>It shows us you&apos;re a real bidder. It isn&apos;t a charge, it covers every lot in this sale, and it is let go when the sale ends. You come back here to place your bid.</p>
                </div>
              )}
              {hold?.held && <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon name="check" size={18} className="shrink-0 text-ok" />Your card hold is in place.</p>}
              {result && !result.ok && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{result.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" disabled={pending || !open} aria-busy={pending} className="flex-1 md:flex-none">
                  {pending ? (needsHold ? "Opening card page…" : "Placing bid…") : needsHold && open ? `Hold ${usd(hold.cents)} on my card` : !open ? "Bidding closed" : (Number.isFinite(cents) && cents > 0 ? `Place bid ${usd(cents)}` : "Place bid")}
                </Button>
                <Button variant="ghost" onClick={close}>Cancel</Button>
              </div>
            </form>
          )}
        </div>
      )}
    </dialog>
  );
}
