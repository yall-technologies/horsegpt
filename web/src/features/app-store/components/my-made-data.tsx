"use client";
import { useRouter } from "next/navigation";
import { deleteMadeEntry } from "../actions/made-entry-delete";
import type { MadeData } from "../domain/made-app";
import { ExportLinks } from "./export-links";
import { SureButton } from "./sure-button";
import { useAppCall } from "./use-app-call";

/** Everything the member saved in made apps, still theirs after an app was taken away. */
export function MyMadeData({ rows }: { rows: readonly MadeData[] }) {
  const router = useRouter();
  const { error, busy, run } = useAppCall();
  if (!rows.length) return null;
  return (
    <section aria-labelledby="data-h" className="grid gap-3">
      <h2 id="data-h">What you saved</h2>
      <p className="text-muted">Only you can see these. Download or delete them any time, even after an app is gone.</p>
      {error && <p role="alert" className="error-box">{error}</p>}
      <ul className="grid gap-3">
        {rows.map((d) => (
          <li key={d.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <p className="long-text"><span className="font-semibold">{d.name}</span> <span className="text-muted"><span className="num">{d.entries}</span> <span>{Number(d.entries) === 1 ? "entry" : "entries"}</span></span></p>
            {d.state === "closed" && <p className="notice">This app isn&rsquo;t open anymore. What you saved is still yours.</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <ExportLinks id={d.id} />
              <SureButton label="Delete all of it" sure="Tap again to delete all" busy={busy} onSure={() => run(() => deleteMadeEntry(d.id, null), () => router.refresh())} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
