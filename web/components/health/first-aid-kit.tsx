"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { KIT, KIT_NOTE, kitStatus } from "@/lib/first-aid";

const KEY = "hg-firstaid-kit";

// The kit list, with a tick for each item you have. The ticks stay on this phone only (browser storage). To keep real
// counts, look up each item by name on the Stock page.
export function FirstAidKit() {
  const [have, setHave] = useState<Set<string>>(new Set());
  useEffect(() => {
    const t = setTimeout(() => { try { setHave(new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[])); } catch { /* none saved */ } }, 0);
    return () => clearTimeout(t);
  }, []);
  const flip = (id: string) => setHave((h) => { const n = new Set(h); if (n.has(id)) n.delete(id); else n.add(id); try { localStorage.setItem(KEY, JSON.stringify([...n])); } catch { /* storage full */ } return n; });
  const st = kitStatus(have);
  return (
    <div className="grid max-w-3xl gap-4">
      <p role="status" aria-live="polite" className="rounded-[12px] border border-line bg-card p-3 font-semibold">{st.have} of {st.total} in your kit.{st.missing.length ? ` Still to get: ${st.missing.length}.` : " Your kit is complete."}</p>
      <ul className="grid gap-2">
        {KIT.map((k) => (
          <li key={k.id}>
            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" checked={have.has(k.id)} onChange={() => flip(k.id)} className="mt-1 h-6 w-6 shrink-0 accent-[#095751]" />
              <span className="min-w-0"><span className="long-text block font-medium">{k.name}</span>
                <span className="block text-[14.5px] text-muted">{k.why} In Stock, look for &ldquo;{k.stockName}&rdquo;.</span></span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-muted">{KIT_NOTE}</p>
      <p>Count what you have in <Link href="/barn/stock">Feed and supply stock</Link> (add each item by the name shown above). Ticks here stay on this device only.</p>
      <p className="text-[14.5px] text-muted">Kit contents follow the University of Minnesota and University of Florida first aid pages (checked 2026-12-16).</p>
    </div>
  );
}
