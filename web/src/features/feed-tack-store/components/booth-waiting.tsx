"use client";
import { Button, ConfirmButton } from "@core/ui";
import { usd } from "@/lib/market/core";
import { waitingSales, type BoothSale } from "../domain/booth-queue";

const clock = (at: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const items = (s: BoothSale) => s.lines.map((l) => `${l.qty} × ${l.title}`).join(", ");

/** What hasn't reached the shop yet, and any sale the shop refused, with why. */
export function WaitingSales({ sales, sending, send, again, remove }: { sales: BoothSale[]; sending: boolean; send: () => void; again: (s: BoothSale) => void; remove: (s: BoothSale) => void }) {
  const waiting = waitingSales(sales);
  const refused = waiting.filter((s) => s.problem);
  return (
    <div aria-live="polite" className="grid gap-2">
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <p className="min-w-0 flex-1 font-semibold"><span className="num">{waiting.length}</span> <span>{waiting.length === 1 ? "sale waiting to send" : "sales waiting to send"}</span></p>
          <Button type="button" onClick={send} disabled={sending} icon="retry">{sending ? "Sending…" : "Send now"}</Button>
        </div>
      )}
      {refused.length > 0 && (
        <ul aria-label="Sales that couldn't be sent" className="grid gap-2">
          {refused.map((s) => (
            <li key={s.offlineKey} className="grid gap-2 rounded-[16px] border border-error-line bg-error-soft p-4">
              <p className="font-semibold long-text"><span>Not sent:</span> <span className="num">{usd(s.totalCents)}</span> · {clock(s.soldAt)} · {items(s)}</p>
              <p>{s.problem}</p>
              <p className="text-[15px]">It is still kept on this phone.</p>
              <div><Button type="button" icon="retry" disabled={sending} onClick={() => again(s)}>Try this sale again</Button></div>
              <form onSubmit={(e) => { e.preventDefault(); remove(s); }}>
                <ConfirmButton label="Take it off this phone" confirmLabel="Yes, throw this sale away" className="btn btn-secondary" />
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
