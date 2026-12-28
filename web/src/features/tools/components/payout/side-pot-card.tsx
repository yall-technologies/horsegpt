"use client";
import { useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Card } from "@core/ui/card";
import { defaultPlacePcts, money, parseMoney, parsePct } from "@/lib/producer-core";
import { sidePot } from "../../domain/side-pot";

const PLACES_TO_START = 3;
const BOXES = [
  { key: "riders", label: "Riders in the side pot", mode: "numeric" }, { key: "fee", label: "Each rider puts in ($)", mode: "decimal" },
  { key: "kept", label: "Kept for costs (%)", mode: "decimal" }, { key: "places", label: "Split by place (%)", mode: "decimal" },
] as const;

/** A sum for a side pot. Nothing is saved and no money moves: whoever runs the pot holds it. */
export function SidePotCard() {
  const [v, setV] = useState({ riders: "", fee: "", kept: "0", places: defaultPlacePcts(PLACES_TO_START).join(", ") });
  const places = v.places.split(/[,\s/]+/).filter(Boolean).map(Number);
  const feeCents = parseMoney(v.fee) ?? 0;
  const r = v.riders && v.fee ? sidePot({ riders: Number(v.riders), feeCents, keptPct: parsePct(v.kept, 0) ?? -1, placePcts: places }) : null;
  const filled = Boolean(v.riders && v.fee);
  return (
    <Card className="grid gap-3">
      <h2>Side pot</h2>
      <p className="text-[15px] text-muted">A quick sum for a side pot among riders. HorseGPT takes no money and holds no money: the person running the pot collects it and pays it out. Check your local rules.</p>
      <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        {BOXES.map((b) => (
          <Field key={b.key} label={b.label} htmlFor={`sp-${b.key}`}>
            <TextInput id={`sp-${b.key}`} inputMode={b.mode} value={v[b.key]} onChange={(e) => setV({ ...v, [b.key]: e.target.value })} />
          </Field>
        ))}
      </div>
      <div aria-live="polite" data-testid="side-pot-answer" className="grid gap-2">
        {!filled && <p className="text-muted">Type the riders and what each puts in.</p>}
        {filled && !r && <p className="font-semibold">Check the numbers: whole riders, dollar amounts, kept under 100%, up to 10 places.</p>}
        {r && "error" in r && <p className="font-semibold">{r.error}</p>}
        {r && !("error" in r) && (
          <>
            <dl className="grid grid-cols-3 gap-2">
              {([["Money in", r.inCents], ["Kept", r.kept], ["Side pot", r.pot]] as const).map(([k, c]) => (
                <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="num text-[20px] font-bold">{money(c)}</dd></div>
              ))}
            </dl>
            <ol className="grid gap-1">
              {r.places.map((c, i) => <li key={i} className="num flex justify-between gap-2 border-t border-line py-1"><span><span>Place</span> {i + 1}</span><span className="font-semibold">{money(c)}</span></li>)}
            </ol>
          </>
        )}
      </div>
    </Card>
  );
}
