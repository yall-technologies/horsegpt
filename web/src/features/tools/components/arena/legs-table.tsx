"use client";
import { useId } from "react";
import { JUMP_ROOM_FT, fromFt, legs, round1, type Layout } from "../../domain/arena";

export function LegsTable({ layout: l }: { layout: Layout }) {
  const id = useId();
  const rows = legs(l);
  const u = l.unit;
  return (
    <section aria-labelledby={id} className="rounded-[16px] border border-line bg-card p-4">
      <h2 id={id} className="mb-2 text-[17px]">Distances and strides</h2>
      {rows.length === 0 ? <p className="text-muted">Add two or more items to see the distance between them, in course order.</p> : (
        <table className="w-full text-[15px]">
          <thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-semibold">From → to</th><th scope="col" className="py-1 text-right font-semibold">Distance</th><th scope="col" className="py-1 text-right font-semibold">Strides</th></tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={`${g.from.id}-${g.to.id}`} className="border-t border-line">
                <td className="py-2">{`${g.fromNo} → ${g.toNo}`}</td>
                <td className="num py-2 text-right">{`${g.distance} ${u}`}</td>
                <td className="num py-2 text-right">{g.strides ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-[14px] text-muted"><span>Stride used:</span> <span>{`${l.stride} ${u}.`}</span> <span>Taken off between two jumps for take-off and landing:</span> <span>{`${round1(fromFt(JUMP_ROOM_FT, u))} ${u}.`}</span></p>
    </section>
  );
}
