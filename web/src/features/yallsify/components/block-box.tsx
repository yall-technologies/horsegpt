"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import { MAX, type Block } from "../domain/site";

type Props = { number: number; block: Block; change: (part: Partial<Block>) => void; remove: () => void; up?: () => void; down?: () => void };

export function BlockBox({ number, block, change, remove, up, down }: Props) {
  const id = useId();
  return (
    <div role="group" aria-label={`Part ${number}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="field grid gap-1"><label htmlFor={`${id}-t`}>Heading of part {number}</label><input id={`${id}-t`} name="block_title" value={block.title} maxLength={MAX.blockTitle} onChange={(e) => change({ title: e.target.value })} className="input min-h-12" /></div>
      <div className="field grid gap-1"><label htmlFor={`${id}-b`}>Words of part {number}</label><textarea id={`${id}-b`} name="block_body" value={block.body} maxLength={MAX.blockBody} rows={4} onChange={(e) => change({ body: e.target.value })} className="input" /></div>
      <div className="flex flex-wrap gap-2">
        {up && <Button size="sm" onClick={up} aria-label={`Move part ${number} up`}>Move up</Button>}
        {down && <Button size="sm" onClick={down} aria-label={`Move part ${number} down`}>Move down</Button>}
        <Button size="sm" variant="danger" onClick={remove} aria-label={`Remove part ${number}`}>Remove</Button>
      </div>
    </div>
  );
}
