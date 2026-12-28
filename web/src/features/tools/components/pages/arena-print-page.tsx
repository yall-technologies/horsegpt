import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArenaSvg } from "../arena/arena-svg";
import { PrintButton } from "@/components/riding/print-button";
import { ErrorState } from "@core/ui/error-state";
import { EL_NAMES, EL_TYPES, inCourse, legs, type Leg, type LengthUnit } from "../../domain/arena";
import { getLayout } from "../../data/arena-layouts";

export const arenaPrintMetadata: Metadata = { title: "Print layout" };

/** More legs than this and the table goes in two columns, so the sheet stays one page. */
const ONE_COLUMN = 18;

function DistanceTable({ rows, unit, caption }: { rows: Leg[]; unit: LengthUnit; caption: string }) {
  return (
    <table className="w-full border-collapse self-start text-[15px] print:text-[11px]">
      <caption className="mb-2 text-left font-semibold print:mb-1">{caption}</caption>
      <thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 print:py-0">From</th><th scope="col">To</th><th scope="col" className="text-right">Distance</th><th scope="col" className="text-right">Strides</th></tr></thead>
      <tbody>
        {rows.map((g) => (
          <tr key={`${g.from.id}-${g.to.id}`} className="border-b border-line">
            <td className="py-1.5 print:py-0">{`${g.fromNo} (${EL_NAMES[g.from.type]})`}</td><td>{`${g.toNo} (${EL_NAMES[g.to.type]})`}</td>
            <td className="num text-right">{`${g.distance} ${unit}`}</td><td className="num text-right">{g.strides ?? "–"}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={4} className="py-2 text-muted">Fewer than two items, so no distances.</td></tr>}
      </tbody>
    </table>
  );
}

// Print-friendly: the drawing big, and the distances and strides in a table. The app frame hides when printing.
export async function ArenaPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { layout, state } = await getLayout(id);
  if (state !== "ok") return <ErrorState title="This layout didn't load." body="Reload the page to try again." />;
  if (!layout) notFound();
  const ls = legs(layout);
  const course = layout.elements.filter(inCourse);
  const counts = EL_TYPES.map((t) => ({ t, n: course.filter((e) => e.type === t).length })).filter((c) => c.n > 0);
  const half = ls.length > ONE_COLUMN ? Math.ceil(ls.length / 2) : ls.length;
  const caption = "Distances and strides, in course order";
  return (
    <div className="print-sheet mx-auto grid max-w-4xl gap-4 print:gap-2">
      <style>{`@media print { @page { margin: 10mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } .print-sheet svg { max-height: 125mm } }`}</style>
      <div className="no-print flex flex-wrap items-center gap-3">
        <PrintButton />
        <Link href={`/arena/${layout.id}`} className="inline-flex min-h-11 items-center">Back to the designer</Link>
      </div>
      <h1 className="long-text">{layout.name}</h1>
      <p className="text-muted"><span>Arena size:</span> <span>{`${layout.width} × ${layout.length} ${layout.unit}.`}</span> <span>Stride:</span> <span>{`${layout.stride} ${layout.unit}.`}</span></p>
      <ArenaSvg layout={layout} title={`${layout.name}: drawing with distances`} className="mx-auto max-h-[80vh] w-full" />
      <div className={half < ls.length ? "grid gap-4 sm:grid-cols-2 print:grid-cols-2" : "grid"}>
        <DistanceTable rows={ls.slice(0, half)} unit={layout.unit} caption={caption} />
        {half < ls.length && <DistanceTable rows={ls.slice(half)} unit={layout.unit} caption="Distances and strides, continued" />}
      </div>
      <p className="text-[14px] text-muted print:text-[11px]">
        <span>In the course:</span> <span>{counts.map((c) => `${EL_NAMES[c.t]} × ${c.n}`).join(", ") || "none"}.</span> <span>Made with HorseGPT.</span>
      </p>
    </div>
  );
}
