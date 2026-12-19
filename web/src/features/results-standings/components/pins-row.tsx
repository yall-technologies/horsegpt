import Link from "next/link";
import type { Pin } from "../data/home-read";
import { Act } from "./act";

// Pinned boards and associations (RS-49), in the member's own order, each with Move up and Unpin.
const hrefOf = (p: Pin) => (p.target_kind === "board" ? `/standings?board=${encodeURIComponent(p.target_ref)}` : `/results/find?q=${encodeURIComponent(p.target_label)}`);

export function PinsRow({ pins, back }: { pins: Pin[]; back: string }) {
  if (!pins.length) return null;
  return (
    <section aria-label="Pinned" className="grid gap-2">
      <h2 className="text-[19px]">Pinned</h2>
      <ol className="grid gap-2 md:grid-cols-2">
        {pins.map((p, i) => (
          <li key={`${p.target_kind}:${p.target_ref}`} className="flex min-h-12 flex-wrap items-center gap-2 rounded-[16px] border border-line bg-card p-3">
            <Link href={hrefOf(p)} className="min-w-0 flex-1 font-semibold">{p.target_label}</Link>
            {i > 0 ? <Act act="pin_set" back={back} values={{ kind: p.target_kind, ref: p.target_ref, order: String(p.pin_order - 1) }} submit="Move up" /> : null}
            <Act act="pin_set" back={back} values={{ kind: p.target_kind, ref: p.target_ref, order: "" }} submit="Unpin" />
          </li>
        ))}
      </ol>
    </section>
  );
}
