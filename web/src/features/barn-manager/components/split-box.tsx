"use client";
import { useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { splitDo } from "../actions/split-do";
import { splitLook } from "../actions/split-look";
import type { Option } from "../domain/spec";
import type { SplitCounts } from "../domain/split";
import { Part } from "./panel";
import { RunButton } from "./tap-button";

const WORDS: Record<keyof SplitCounts, string> = { locations: "Locations", areas: "Areas", horses: "Horses", stock: "Stock items", equipment: "Tools and machines", repairs: "Repairs", turnout: "Turnout groups" };

/** Splitting a ranch in two: pick what goes, see what that moves, then do it. */
export function SplitBox({ barn, sites }: { barn: string; sites: readonly Option[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [counts, setCounts] = useState<SplitCounts | null>(null);
  const flip = (id: string) => { setCounts(null); setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]); };
  const look = async () => { const r = await splitLook(barn, picked); setCounts(r.counts ?? null); return { ok: !r.error, message: r.error ?? "Nothing has moved yet. This is what would." }; };
  return (
    <Part title="Split this ranch in two" about="Locations you pick go to a new ranch that you also own, with everything in them. Your team goes with them.">
      <div className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
        <Field label="Name of the new ranch" htmlFor="split-name"><TextInput id="split-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        <fieldset className="grid gap-2"><legend className="mb-1.5 font-semibold">Locations that move</legend>
          {sites.map((s) => <label key={s.value} className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={picked.includes(s.value)} onChange={() => flip(s.value)} />{s.label}</label>)}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <RunButton label="See what would move" go={look} />
          {counts && name.trim() && <RunButton label="Split the ranch" ask="Tap again to split it" variant="danger" go={() => splitDo(barn, name, picked)} />}
        </div>
        {counts && <dl className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">{Object.entries(WORDS).map(([k, w]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{w}</dt><dd className="num font-semibold">{counts[k as keyof SplitCounts]}</dd></div>)}</dl>}
      </div>
    </Part>
  );
}
