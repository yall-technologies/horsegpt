"use client";
import { useActionState, useState } from "react";
import { Button, ConfirmButton } from "@core/ui";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { usd } from "@/lib/market/core";
import { saveCode } from "../actions/shop-code-save";
import type { ShopCode } from "../domain/shop-types";

const CODE_MAX = 20;

/** Turns one code off, or back on, keeping everything else about it. */
function Toggle({ shop, c }: { shop: string; c: ShopCode }) {
  const [state, run, pending] = useActionState(saveCode, null);
  const hidden = {
    shop, code: c.code, kind: c.percent_off ? "percent" : "amount", value: c.percent_off ? String(c.percent_off) : ((c.cents_off ?? 0) / 100).toFixed(2),
    ends_at: c.ends_at ?? "", uses_max: c.uses_max ? String(c.uses_max) : "", off: c.off ? "" : "on",
  };
  return (
    <form action={run} className="grid gap-1">
      {Object.entries(hidden).map(([k, val]) => <input key={k} type="hidden" name={k} value={val} />)}
      <div>{c.off ? <Button type="submit" disabled={pending} aria-label={`Turn on ${c.code}`}>Turn on</Button>
        : <ConfirmButton label="Turn off" confirmLabel="Yes, turn it off" aria={`Turn off ${c.code}`} disabled={pending} className="btn btn-secondary" />}</div>
      <FormNote result={state} />
    </form>
  );
}

export function Codes({ shop, codes, tz }: { shop: string; codes: ShopCode[]; tz: string }) {
  const [state, run, pending] = useActionState(saveCode, null);
  const [kind, setKind] = useState("percent");
  const [ends, setEnds] = useState("");
  return (
    <div className="grid gap-3">
      {codes.length > 0 && (
        <ul aria-label="Your codes" className="grid gap-2">
          {codes.map((c) => (
            <li key={c.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
              <p className="font-semibold long-text">{c.code}{c.off && <span> · <span>Turned off</span></span>}</p>
              <p className="text-[15px]">{c.percent_off ? <><span className="num">{c.percent_off}%</span> <span>off</span></> : <><span className="num">{usd(c.cents_off ?? 0)}</span> <span>off</span></>}</p>
              <p className="text-[15px] text-muted"><span>Times used:</span> <span className="num">{c.uses}</span>{c.uses_max && <> <span>of</span> <span className="num">{c.uses_max}</span></>}
                {c.ends_at && <> · <span>Ends</span> {new Date(c.ends_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: tz })}</>}</p>
              <Toggle shop={shop} c={c} />
            </li>
          ))}
        </ul>
      )}
      <form action={run} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
        <input type="hidden" name="shop" value={shop} />
        <input type="hidden" name="ends_at" value={ends ? new Date(`${ends}T23:59:59`).toISOString() : ""} />
        <Field label="New code" htmlFor="code-code" hint="3 to 20 letters and numbers."><TextInput id="code-code" name="code" required maxLength={CODE_MAX} autoCapitalize="characters" /></Field>
        <div className="grid gap-2 md:grid-cols-2">
          <Field label="Kind of discount" htmlFor="code-kind"><Select id="code-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="percent">Percent off</option><option value="amount">Dollars off</option></Select></Field>
          <Field label="How much off" htmlFor="code-value"><TextInput id="code-value" name="value" required inputMode="decimal" /></Field>
          <Field label="Last day (not required)" htmlFor="code-ends"><TextInput id="code-ends" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} /></Field>
          <Field label="Most times it can be used (not required)" htmlFor="code-uses"><TextInput id="code-uses" name="uses_max" inputMode="numeric" /></Field>
        </div>
        <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save code"}</Button></div>
        <FormNote result={state} />
      </form>
    </div>
  );
}
