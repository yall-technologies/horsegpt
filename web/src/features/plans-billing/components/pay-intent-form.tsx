"use client";
import { useState } from "react";
import Link from "next/link";
import { YallsPayButton } from "./yalls-pay-button";

const CENTS_PER_DOLLAR = 100;
const DOLLAR_DECIMALS = 2;
const DOLLAR_RE = /^\d+(?:\.\d{0,2})?$/;

type PayIntentResponse = {
  ok?: boolean;
  id?: string;
  url?: string;
  checkout_url?: string;
  result?: string;
  error?: string;
};

type PayState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "started"; formattedAmount: string; intentId: string | null; replayed: boolean };

function parseDollarsToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!cleaned || !DOLLAR_RE.test(cleaned)) return null;
  const dollars = Number(cleaned);
  if (!Number.isFinite(dollars) || dollars <= 0) return null;
  return Math.round(dollars * CENTS_PER_DOLLAR);
}

function formatCents(cents: number): string {
  return `$${(cents / CENTS_PER_DOLLAR).toFixed(DOLLAR_DECIMALS)}`;
}

function safeRedirectUrl(candidate: string | undefined): string | null {
  if (!candidate) return null;
  if (candidate.startsWith("/")) return candidate;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export function PayIntentForm() {
  const [dollars, setDollars] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<PayState>({ kind: "idle" });

  function handleBlur() {
    const cents = parseDollarsToCents(dollars);
    if (cents !== null) {
      setDollars((cents / CENTS_PER_DOLLAR).toFixed(DOLLAR_DECIMALS));
    }
  }

  async function pay() {
    const amountCents = parseDollarsToCents(dollars);
    if (amountCents === null) {
      setState({ kind: "error", message: "Enter a valid dollar amount (for example, 25.00)." });
      return;
    }
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const key = crypto.randomUUID();
      const res = await fetch("/pay/intent", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({ kind: "checkout", amount_cents: amountCents }),
      });
      const data = (await res.json().catch(() => null)) as PayIntentResponse | null;
      if (!res.ok) {
        setState({ kind: "error", message: data?.error || "Yalls Pay could not start." });
        return;
      }
      const nextUrl = safeRedirectUrl(data?.checkout_url ?? data?.url);
      if (nextUrl) {
        window.location.assign(nextUrl);
        return;
      }
      setDollars("");
      setState({
        kind: "started",
        formattedAmount: formatCents(amountCents),
        intentId: data?.id ?? null,
        replayed: data?.result === "replay",
      });
    } catch {
      setState({ kind: "error", message: "Network error while starting Yalls Pay. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <label className="grid justify-items-center gap-1 text-[15px] text-muted">
        Amount
        <div className="flex items-center text-[44px] font-bold tracking-[-.03em] text-ink">
          <span aria-hidden="true">$</span>
          <input
            className="num w-[5ch] min-w-0 bg-transparent outline-offset-4"
            inputMode="decimal"
            placeholder="0.00"
            value={dollars}
            onChange={(e) => setDollars(e.target.value)}
            onBlur={handleBlur}
            disabled={busy}
          />
        </div>
      </label>
      <YallsPayButton label={busy ? "Starting checkout..." : "Yalls Pay"} disabled={busy} onPay={() => void pay()} />
      {state.kind === "error" ? (
        <p className="text-muted" role="alert">{state.message}</p>
      ) : null}
      {state.kind === "started" ? (
        <div className="grid gap-1 rounded-[14px] bg-side p-3 text-[15px]" role="status">
          <p className="font-semibold">
            {state.replayed ? "Payment already recorded" : "Payment started"} · {state.formattedAmount}
          </p>
          {state.intentId ? <p className="text-muted">Reference: {state.intentId}</p> : null}
          <div className="flex flex-wrap gap-3 pt-1">
            <Link className="font-semibold underline" href="/wallet">View Yalls Cash</Link>
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setState({ kind: "idle" })}
            >
              Start another payment
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
