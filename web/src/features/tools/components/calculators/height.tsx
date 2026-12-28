"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Answer, Big, Grid, Line, Source, n } from "../calc-parts";
import { PONY_MAX_IN, heightAll } from "../../domain/height";
import { cmToIn, num, parseHands, type Units } from "@/lib/units-system";

type From = "hands" | "in" | "cm";
const HALF_INCH = 0.5;

export function HeightCalc({ units }: { units: Units }) {
  const id = useId();
  const [from, setFrom] = useState<From>(units === "metric" ? "cm" : "hands");
  const [v, setV] = useState("");
  const [half, setHalf] = useState(false);
  const hands = parseHands(v);
  const inches = from === "hands" ? (hands === null ? NaN : hands + (half ? HALF_INCH : 0)) : from === "in" ? n(v) : cmToIn(n(v));
  const h = heightAll(inches);
  const badHands = from === "hands" && v.trim() !== "" && !h;
  const pony = heightAll(PONY_MAX_IN);
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="I have the height in" htmlFor={`${id}-f`}>
          <Select id={`${id}-f`} value={from} onChange={(e) => { setFrom(e.target.value as From); setV(""); setHalf(false); }}>
            <option value="hands">Hands (like 15.2)</option><option value="in">Inches</option><option value="cm">Centimetres</option>
          </Select>
        </Field>
        <Field label="Height at the withers" htmlFor={`${id}-v`} hint={from === "hands" ? "15.2 means 15 hands 2 inches. The number after the dot is 0, 1, 2 or 3." : undefined}>
          <TextInput id={`${id}-v`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-describedby={from === "hands" ? `${id}-v-hint` : undefined} />
        </Field>
      </Grid>
      {from === "hands" && (
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" className="h-6 w-6" checked={half} onChange={(e) => setHalf(e.target.checked)} />
          <span>Plus half an inch</span>
        </label>
      )}
      <Answer empty={badHands ? "In hands, the number after the dot is inches and only goes 0 to 3 (15.4 would be 16.0)." : "Type a height to convert it."} tone={badHands ? "warn" : "ok"}>
        {h && <>
          <Big>{units === "metric" ? <><span>{num(h.cm, 1)}</span> <span>cm</span></> : <><span>{h.hands}</span> <span>hands</span></>}</Big>
          <Line label="Hands:">{h.hands}</Line>
          <Line label="Inches:">{num(h.inches, 1)}</Line>
          <Line label="Centimetres:">{num(h.cm, 1)}</Line>
          <p className="mt-1">{h.pony ? "Pony height." : "Horse height."}</p>
        </>}
      </Answer>
      {pony && <p className="text-[15px] text-muted"><span>A pony is no taller than, in hands:</span> <span className="num">{pony.hands}</span></p>}
      <Source>1 hand is exactly 4 inches and 1 inch is exactly 2.54 cm. Pony height: FEI and US Equestrian.</Source>
    </div>
  );
}
