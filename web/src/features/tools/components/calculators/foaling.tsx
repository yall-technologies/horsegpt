"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Answer, Big, Grid, Line, Source } from "../calc-parts";
import { useToolsRules } from "../tools-rules";
import { foalingDates } from "../../domain/foaling";

const fmtDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function FoalingCalc({ today }: { today: string }) {
  const id = useId();
  const { foaling } = useToolsRules();
  const [bred, setBred] = useState("");
  const [last, setLast] = useState("");
  const r = foalingDates(bred, last || null, foaling);
  const days = r ? r.daysFrom(today) : null;
  return (
    <div className="grid gap-4">
      <Grid>
        <Field label="Bred on (or first breeding)" htmlFor={`${id}-b`}><TextInput id={`${id}-b`} type="date" value={bred} onChange={(e) => setBred(e.target.value)} /></Field>
        <Field label="Last breeding (optional)" htmlFor={`${id}-l`} hint="If she was bred more than once, the due date counts from the last."><TextInput id={`${id}-l`} type="date" value={last} min={bred || undefined} onChange={(e) => setLast(e.target.value)} aria-describedby={`${id}-l-hint`} /></Field>
      </Grid>
      <Answer empty="Pick the breeding date to see when the foal is due.">
        {r && <>
          <Big><span>Due about</span> <span>{fmtDate(r.due)}</span></Big>
          <Line label="Most mares foal between:">{fmtDate(r.early)} - {fmtDate(r.late)}</Line>
          <Line label="Usual days in foal:">{foaling.early} - {foaling.late}</Line>
          {days !== null && days >= 0 && days <= foaling.late && <Line label="Days since breeding:">{days}</Line>}
          <p className="mt-1">Mares vary a lot. Ask your vet about pregnancy checks and the vaccines due before foaling.</p>
        </>}
      </Answer>
      <Source>eXtension HorseQuest, management of the pregnant mare.</Source>
    </div>
  );
}
