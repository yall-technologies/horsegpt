import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArenaSvg } from "@/components/riding/arena-svg";
import { PrintButton } from "@/components/riding/print-button";
import { ErrorState } from "@/components/ui/error-state";
import { EL_NAMES, legs, numbers } from "@/lib/arena";
import { getLayout } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Print layout" };

// Print-friendly: the drawing big, and the distances and strides in a table. The app frame hides when printing.
export default async function ArenaPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { layout, state } = await getLayout(id);
  if (state !== "ok") return <ErrorState title="This layout didn't load." body="Reload the page to try again." />;
  if (!layout) notFound();
  const ls = legs(layout);
  const no = numbers(layout.elements);
  return (
    <div className="print-sheet mx-auto grid max-w-4xl gap-4">
      <style>{`@media print { @page { margin: 12mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } }`}</style>
      <div className="no-print flex flex-wrap items-center gap-3">
        <PrintButton />
        <Link href={`/arena/${layout.id}`}>Back to the designer</Link>
      </div>
      <h1 className="long-text">{layout.name}</h1>
      <p className="text-muted">{layout.width} × {layout.length} {layout.unit} arena · stride {layout.stride} {layout.unit}</p>
      <ArenaSvg layout={layout} title={`${layout.name}: drawing with distances`} className="mx-auto max-h-[80vh] w-full" />
      <table className="w-full border-collapse text-[15px]">
        <caption className="mb-2 text-left font-semibold">Distances and strides, in course order</caption>
        <thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5">From</th><th scope="col">To</th><th scope="col" className="text-right">Distance</th><th scope="col" className="text-right">Strides</th></tr></thead>
        <tbody>
          {ls.map((g, i) => (
            <tr key={i} className="border-b border-line">
              <td className="py-1.5">{g.fromNo} ({EL_NAMES[g.from.type]})</td><td>{g.toNo} ({EL_NAMES[g.to.type]})</td>
              <td className="num text-right">{g.distance} {layout.unit}</td><td className="num text-right">{g.strides ?? "–"}</td>
            </tr>
          ))}
          {ls.length === 0 && <tr><td colSpan={4} className="py-2 text-muted">Fewer than two items, so no distances.</td></tr>}
        </tbody>
      </table>
      <p className="text-[14px] text-muted">{layout.elements.length} items: {layout.elements.map((e, i) => `${no[i]} ${EL_NAMES[e.type].toLowerCase()}`).join(", ") || "none"}. Made with HorseGPT.</p>
    </div>
  );
}
