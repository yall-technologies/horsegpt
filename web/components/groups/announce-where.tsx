"use client";
import { useId, useState } from "react";

type Props = { barns: { barn_id: string; name: string }[]; barn: string; sites: Record<string, { key: string; label: string }[]> };

/** Which barn an announcement is for, and which of its locations. A barn with one place isn't asked. */
export function AnnounceWhere({ barns, barn, sites }: Props) {
  const [picked, setPicked] = useState(barn);
  const id = useId();
  const places = sites[picked] ?? [];
  return (
    <>
      {barns.length > 1 ? (
        <div className="field">
          <label htmlFor={`${id}-barn`}>Barn</label>
          <select id={`${id}-barn`} name="barn" value={picked} onChange={(e) => setPicked(e.target.value)} className="input">
            {barns.map((b) => <option key={b.barn_id} value={b.barn_id}>{b.name}</option>)}
          </select>
        </div>
      ) : <input type="hidden" name="barn" value={barns[0]?.barn_id ?? ""} />}
      {places.length > 0 && (
        <div className="field">
          <label htmlFor={`${id}-site`}>Which location?</label>
          <select id={`${id}-site`} name="site" key={picked} defaultValue="" className="input" aria-describedby={`${id}-site-hint`}>
            <option value="">All of them</option>
            {places.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <p id={`${id}-site-hint`} className="text-[15px] text-muted">One location reaches the people who work there and boarders with a horse there.</p>
        </div>
      )}
    </>
  );
}
