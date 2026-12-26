import { EmptyState } from "@core/ui/empty-state";
import { staffPatterns } from "../../data/admin-video";
import { PatternForm } from "./pattern-form";
import { FOLD, LoadFailed } from "./parts";

export async function PatternsTab() {
  const { rows, failed } = await staffPatterns();
  if (failed) return <LoadFailed />;
  return (
    <div className="grid gap-3">
      <p className="text-[15px]">Members see only the patterns that are on.</p>
      {!rows.length && <EmptyState icon="video" title="No patterns yet" body="Add one below." />}
      {rows.map((p) => (
        <details key={p.key} className={FOLD}>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">{p.name}{!p.active && " (off)"}</summary>
          <PatternForm pattern={p} />
        </details>
      ))}
      <details className={FOLD}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Add a pattern</summary>
        <PatternForm />
      </details>
    </div>
  );
}
