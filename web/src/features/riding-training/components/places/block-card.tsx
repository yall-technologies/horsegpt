"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { HOW_LABEL } from "../../domain/ride-core";

export type Named = { id: string; name: string };
export type Choice = { keep: boolean; horse: string; day: string; how: number };

export function BlockCard({ n, summary, choice, driving, horses, dayTypes, last, change, move, join, split }: {
  n: number; summary: string; choice: Choice; driving: boolean; horses: Named[]; dayTypes: Named[]; last: boolean;
  change: (c: Partial<Choice>) => void; move: (minutes: number) => void; join: () => void; split: (clock: string) => void;
}) {
  const id = useId();
  const [at, setAt] = useState("");
  return (
    <li>
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px]">Block {n}</h2>
          {driving && <Badge tone="gold">Driving</Badge>}
          <span className="long-text text-muted">{summary}</span>
        </div>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-6 w-6" checked={!choice.keep} onChange={(e) => change({ keep: !e.target.checked })} />
          <span>Not a ride: driving, lunch</span>
        </label>
        {choice.keep && (
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={`Horse for block ${n}`} htmlFor={`${id}-horse`}>
              <Select id={`${id}-horse`} value={choice.horse} onChange={(e) => change({ horse: e.target.value })}>
                <option value="">Assign a horse later</option>
                <HorseOptions horses={horses} />
              </Select>
            </Field>
            <Field label={`Kind of day for block ${n}`} htmlFor={`${id}-day`}>
              <Select id={`${id}-day`} value={choice.day} onChange={(e) => change({ day: e.target.value })}>
                {dayTypes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label={`How block ${n} went`} htmlFor={`${id}-how`}>
              <Select id={`${id}-how`} value={choice.how} onChange={(e) => change({ how: Number(e.target.value) })}>
                <option value={0}>Not saying</option>
                {Object.entries(HOW_LABEL).map(([v, words]) => <option key={v} value={v}>{words}</option>)}
              </Select>
            </Field>
          </div>
        )}
        <details>
          <summary className="min-h-12 cursor-pointer py-3 font-semibold">Change where block {n} starts and ends</summary>
          <div className="grid gap-3">
            {!last && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => move(-1)}>End 1 minute earlier</Button>
                <Button size="sm" onClick={() => move(1)}>End 1 minute later</Button>
                <Button size="sm" onClick={join}>Join with next</Button>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Field label={`Split block ${n} at`} htmlFor={`${id}-split`}>
                <TextInput id={`${id}-split`} type="time" value={at} onChange={(e) => setAt(e.target.value)} />
              </Field>
              <Button size="sm" disabled={!at} onClick={() => { split(at); setAt(""); }}>Split</Button>
            </div>
          </div>
        </details>
      </Card>
    </li>
  );
}
