import { whenIn } from "@/lib/producer-core";
import { drawHistory } from "../data/draw-reads";
import { summaryClass } from "./section";

const KINDS: Record<string, string> = { random: "Random draw", slowest_first: "Short go, slowest to fastest", move: "Rider moved", late_entry: "Late entry added" };

/** Every draw and change, so a draw can be shown to be fair. */
export async function DrawHistory({ classId, name, tz }: { classId: string; name: string; tz: string }) {
  const h = await drawHistory(classId);
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className={summaryClass}>How this draw was made<span className="sr-only">: {name}</span></summary>
      <div className="grid gap-2 py-2">
        <p className="text-[15px]">The computer makes a new random number at each draw. Nobody picks it, and it is saved here, so anyone can see the draw was not hand picked.</p>
        {h.failed ? <p role="alert">This can&apos;t be read right now. Try again in a minute.</p>
          : !h.rows.length ? <p className="text-[15px] text-muted">No draw is written down yet.</p> : (
            <ol className="grid gap-2">
              {h.rows.map((d) => (
                <li key={d.id} className="rounded-[12px] bg-side p-3 text-[15px]">
                  <p className="font-semibold">{KINDS[d.kind] ?? "Change"}</p>
                  <p>{whenIn(d.made_at, tz)} · {d.who}</p>
                  {d.detail && <p className="long-text">{d.detail}</p>}
                  {d.seed && <p className="break-all"><span>Random number: </span>{d.seed}</p>}
                </li>
              ))}
            </ol>
          )}
      </div>
    </details>
  );
}
