import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { videoSwitches } from "../data/rules";
import { runPictures } from "../data/run-pictures";
import { boardRuns, listArenas, listPatterns } from "../data/runs";
import { arenaFromPath, type Address } from "../domain/run-filter";
import { RunCardLink } from "./run-card";
import { SwitchedOff } from "./switched-off";

export const arenaMetadata: Metadata = { title: "Arena runs" };

const MATCHES = 500;

/** The fastest shared run of each horse at one arena, for one pattern and size. */
export async function ArenaPage({ params, searchParams }: { params: Promise<{ arena: string }>; searchParams: Promise<Address> }) {
  const [switches, { arena: segment }, address] = await Promise.all([videoSwitches(), params, searchParams]);
  if (!switches.boards) return <SwitchedOff title="Arenas" what="Arena lists are" />;
  const key = arenaFromPath(segment);
  if (!key) notFound();
  const [arenas, patterns] = await Promise.all([listArenas(key, MATCHES), listPatterns()]);
  if (arenas.failed) return <ErrorState title="This arena didn't load" body="It may be a weak signal. Reload the page to try again." />;
  const arena = arenas.rows.find((a) => a.arena_key === key);
  if (!arena) notFound();
  const here = patterns.filter((p) => arena.patterns.includes(p.key));
  const pattern = here.find((p) => p.key === address.pattern) ?? here[0];
  // Times over different sizes don't compare, so the screen says so until one size is picked.
  const sizes = pattern && pattern.sizes.length > 1 ? pattern.sizes : [];
  const size = sizes.find((s) => s.key === address.size);
  const board = pattern ? await boardRuns(key, pattern.key, size?.key ?? null) : { rows: [], failed: false };
  const pictures = await runPictures(board.rows);
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video/arenas" className="inline-flex min-h-11 items-center">Arenas</Link></p>
      <PageHeader title={arena.arena} sub={arena.place ?? undefined} />
      <p role="note" className="mb-4 rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]">
        Filmed runs members shared. These are not official results. <Link href="/results" className="underline">See results</Link>.
      </p>
      {pattern && (
        <form key={`${pattern.key} ${size?.key ?? ""}`} method="get" aria-label="Pick a pattern and size" className="mb-5 grid max-w-[760px] items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Pattern" htmlFor="ab-pattern">
            <Select id="ab-pattern" name="pattern" defaultValue={pattern.key}>{here.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</Select>
          </Field>
          {sizes.length > 0 ? (
            <Field label="Size" htmlFor="ab-size">
              <Select id="ab-size" name="size" defaultValue={size?.key ?? ""}><option value="">Every size</option>{sizes.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</Select>
            </Field>
          ) : <span />}
          <Button type="submit" variant="primary">Show runs</Button>
        </form>
      )}
      {sizes.length > 0 && !size && board.rows.length > 1 && <p className="mb-4 text-[15px] text-muted">These runs may be on different sizes. Pick a size to compare times.</p>}
      {board.failed ? (
        <ErrorState title="The runs didn't load" body="It may be a weak signal. Reload the page to try again." />
      ) : board.rows.length === 0 ? (
        <EmptyState icon="video" title="No shared runs here yet" body="A run shows here when its rider shares it with everybody." action={{ label: "See other arenas", href: "/video/arenas" }} />
      ) : (
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {board.rows.map((r, i) => (
            <li key={r.run_id} className="grid min-w-0 grid-rows-[auto_1fr] gap-1">
              <span className="font-bold tabular-nums">{i + 1}.</span>
              <RunCardLink run={r} picture={r.poster_path ? pictures[r.poster_path] : undefined} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
