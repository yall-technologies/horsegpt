import { Badge, Button, Card } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { needWords, type SellerState } from "../domain/seller-state";
import type { SellerView } from "../services/seller-view";

type Words = { badge: string; tone: "ok" | "gold" | "warn" | "danger" | "neutral"; title: string; body: string; button?: string };
const WORDS: Record<SellerState, Words> = {
  none: { badge: "Not set up", tone: "neutral", title: "Get paid by card", body: "Stripe handles the cards and sends the money to your bank. You sign up on Stripe's own page, and HorseGPT never sees your bank or tax details.", button: "Set up with Stripe" },
  started: { badge: "Not finished", tone: "warn", title: "Finish signing up", body: "Stripe kept what you filled in. Go on where you left off.", button: "Go on with Stripe" },
  needs: { badge: "Stripe needs more", tone: "warn", title: "Stripe needs something more", body: "You can't be paid by card until this is done.", button: "Finish it with Stripe" },
  checking: { badge: "Being checked", tone: "neutral", title: "Stripe is checking your details", body: "There's nothing for you to do. We'll tell you when it's done." },
  ready: { badge: "Ready", tone: "ok", title: "You can be paid by card", body: "Stripe has cleared your account." },
  blocked: { badge: "Closed by Stripe", tone: "danger", title: "You can't be paid by card", body: "Stripe has closed this account. Stripe decides this, not HorseGPT. Look for an email from Stripe that says why. Buyers can still pay you directly." },
};

function OpenStripe({ label, child }: { label: string; child: string | null }) {
  return (
    <form action="/pay/seller/open" method="post">
      {child && <input type="hidden" name="child" value={child} />}
      <Button type="submit" variant="primary">{label}</Button>
    </form>
  );
}

/** Where the seller stands, what Stripe still needs, and the one button that helps. `mayOpen` is off for a seller under 18. */
export function SellerStatus({ view, child, mayOpen, tz }: { view: SellerView; child: string | null; mayOpen: boolean; tz: string }) {
  const w = WORDS[view.state];
  const more = view.state === "ready" && view.needs.length > 0;
  const button = more ? "Finish it with Stripe" : w.button;
  return (
    <Card className="grid gap-3">
      <div><Badge tone={w.tone}>{w.badge}</Badge></div>
      <h2 className="text-[21px]">{w.title}</h2>
      <p className="max-w-prose">{w.body}</p>
      {view.state === "ready" && !view.cleared && <p className="font-semibold">Card payments stay closed until a linked parent or guardian sets this up again.</p>}
      {view.needs.length > 0 && view.state !== "started" && (
        <div className="grid gap-1">
          <h3 className="text-[16px]">What Stripe still needs</h3>
          <ul className="list-disc pl-5">{needWords(view.needs).map((n) => <li key={n}>{n}</li>)}</ul>
          {view.due_at && <p><span className="font-semibold">Send it by</span> <span>{longDate(new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(view.due_at)))}</span></p>}
        </div>
      )}
      {view.on && mayOpen && button && <OpenStripe label={button} child={child} />}
    </Card>
  );
}
