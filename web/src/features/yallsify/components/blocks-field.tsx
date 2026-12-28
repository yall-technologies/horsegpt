"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import type { Block } from "../domain/site";
import { BlockBox } from "./block-box";

type Row = Block & { key: number };

/** The website's own words, part by part: add, change, move and remove. Nothing changes until the form is saved. */
export function BlocksField({ initial, max }: { initial: Block[]; max: number }) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((b, key) => ({ ...b, key })));
  const [next, setNext] = useState(initial.length);
  const add = () => { setRows([...rows, { key: next, title: "", body: "" }]); setNext(next + 1); };
  const change = (key: number, part: Partial<Block>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  const move = (at: number, by: number) => {
    const out = [...rows], [row] = out.splice(at, 1);
    if (row) out.splice(at + by, 0, row);
    setRows(out);
  };
  return (
    <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <legend className="label">Your words</legend>
      <p className="text-[14.5px] text-muted">About you, your prices, your rules. Each part has a heading and words. Changes show after you save.</p>
      {rows.map((r, i) => (
        <BlockBox key={r.key} number={i + 1} block={r} change={(part) => change(r.key, part)} remove={() => setRows(rows.filter((x) => x.key !== r.key))}
          up={i > 0 ? () => move(i, -1) : undefined} down={i < rows.length - 1 ? () => move(i, 1) : undefined} />
      ))}
      {rows.length < max ? <Button icon="plus" onClick={add} className="justify-self-start">Add a part</Button> : <p className="text-muted">That&rsquo;s the most parts one website can hold.</p>}
    </fieldset>
  );
}
