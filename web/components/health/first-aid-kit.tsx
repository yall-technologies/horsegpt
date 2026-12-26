"use client";
import { useMemo } from "react";
import Link from "next/link";
import { KIT, KIT_NOTE, kitStatus } from "@/lib/first-aid";
import { useAccount, whereNote } from "@/components/money/use-account";

const KEY = "hg-firstaid-kit";

// The kit list, with a tick for each item you have. Ticks are saved on the account (horsegpt.member_settings.first_aid_kit),
// so they show on phone and laptop. To keep real counts, look up each item by name on the Stock page.
export function FirstAidKit() {
  const [stored, store, where] = useAccount("first_aid_kit", KEY);
  const have = useMemo(() => { try { const a = JSON.parse(stored ?? "[]"); return new Set<string>(Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : []); } catch { return new Set<string>(); } }, [stored]);
  const flip = (id: string) => { const n = new Set(have); if (n.has(id)) n.delete(id); else n.add(id); store(JSON.stringify([...n])); };
  const st = kitStatus(have);
  return (
    <div className="grid max-w-3xl gap-4">
      <p role="status" aria-live="polite" className="rounded-[12px] border border-line bg-card p-3 font-semibold">{where === "loading" ? "Loading your kit..." : <>{st.have} of {st.total} in your kit.{st.missing.length ? ` Still to get: ${st.missing.length}.` : " Your kit is complete."}</>}</p>
      <ul className="grid gap-2">
        {KIT.map((k) => (
          <li key={k.id}>
            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" checked={have.has(k.id)} disabled={where === "loading"} onChange={() => flip(k.id)} className="mt-1 h-6 w-6 shrink-0 accent-[#095751]" />
              <span className="min-w-0"><span className="long-text block font-medium">{k.name}</span>
                <span className="block text-[14.5px] text-muted">{k.why} In Stock, look for &ldquo;{k.stockName}&rdquo;.</span></span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-muted">{KIT_NOTE}</p>
      <p>Count what you have in <Link href="/barn/stock">Feed and supply stock</Link> (add each item by the name shown above).</p>
      <p className="text-[14.5px] text-muted" data-testid="kit-where">{whereNote(where)}</p>
      <p className="text-[14.5px] text-muted">Kit contents follow the University of Minnesota and University of Florida first aid pages (checked Dec 16, 2026).</p>
    </div>
  );
}
