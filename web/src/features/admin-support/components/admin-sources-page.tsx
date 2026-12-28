import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { adminSources } from "../server/data-sources";
import { NotOnYet, Section } from "./bits";
import { SourceCard } from "./source-card";

export const adminSourcesMetadata: Metadata = { title: "Data sources" };

const GROUPS = [
  { kind: "puller", title: "Automatic pullers", sub: "Jobs that go and fetch outside facts on a timer.", empty: "No automatic puller is set up." },
  { kind: "source", title: "Named sources", sub: "Who the outside facts come from, and where they may show.", empty: "No named source is set up." },
] as const;

export async function AdminSources() {
  await requireAdmin();
  const res = await adminSources();
  return (
    <>
      <PageHeader title="Data sources" sub="Where the site's outside facts come from. Each one can be stopped on its own." />
      {res.allStopped && (
        <p role="status" className="notice mb-4 text-[15px]">
          The main stop switch for imports is on, so no puller starts, even one marked Running.{" "}
          <Link href="/admin/settings" className="inline-flex min-h-11 items-center font-semibold">Go to settings</Link>
        </p>
      )}
      {res.state === "error" ? <ErrorState title="The sources didn't load" body="Reload the page to try again. Nothing was changed." />
        : res.state === "missing" ? <NotOnYet what="The source list" />
        : GROUPS.map((g) => {
          const rows = res.rows.filter((s) => s.kind === g.kind);
          return (
            <Section key={g.kind} id={g.kind} title={g.title} sub={g.sub}>
              {rows.length === 0 ? <EmptyState icon="shield" title={g.empty} />
                : <ul className="grid gap-3 md:grid-cols-2">{rows.map((s) => <li key={s.id}><SourceCard s={s} /></li>)}</ul>}
            </Section>
          );
        })}
    </>
  );
}
