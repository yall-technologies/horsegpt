import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import { getMe } from "@core/supabase/server";
import { fileLinks, getPattern } from "@/lib/data/learn";
import { disciplineLabel, isUuid, orgByCode, sourceDomainSafe } from "@/lib/learn-core";
import { ButtonLink, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { AdminBar, BackLink, NotOnYet, OwnerBar, SectionTitle } from "@/components/learn/parts";
import { Practise } from "@/components/learn/practise";
import { ListenButton } from "@/components/learn/listen-button";

const readPattern = cache(getPattern);
export const generateMetadata = pageTitle<{ id: string }>("Pattern", async ({ id }) => (isUuid(id) ? (await readPattern(id)).row?.title : null));

export default async function PatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <BackLink href="/learn/patterns" label="Patterns and tests" />;
  const [r, me] = await Promise.all([isUuid(id) ? readPattern(id) : Promise.resolve({ row: null, state: "ok" as const }), getMe()]);
  const p = r.row;
  if (r.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="The pattern library" /></div>;
  if (r.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this pattern" href={`/learn/patterns/${id}`} /></div>;
  if (!p) {
    return <div className="mx-auto max-w-[760px]">{back}<EmptyState title="This pattern isn't available" body="It may have been removed, or it's private to the member who added it." action={{ label: "See all patterns", href: "/learn/patterns" }} /></div>;
  }
  const here = `/learn/patterns/${p.id}`;
  const file = p.file_path ? (await fileLinks([p.file_path]))[p.file_path] : null;
  const org = orgByCode(p.organization);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <div>{back}
        <PageHeader title={p.title} sub={<span>{disciplineLabel(p.discipline)}{p.organization ? ` · ${org?.name ?? p.organization}` : ""} · added by {p.mine ? "you" : p.author_name}</span>}
          action={p.mine ? <ButtonLink href={`/learn/new?kind=pattern&edit=${p.id}`} size="sm" icon="pencil">Edit</ButtonLink> : undefined} />
      </div>
      {p.mine && <OwnerBar kind="pattern" id={p.id} status={p.status} back={here} barnName={p.barn_name} hidden={p.hidden} />}
      {me?.isAdmin && <AdminBar kind="pattern" id={p.id} status={p.status} hidden={p.hidden} back={here} />}

      {p.official_url ? (
        <Card tone="cream" className="grid gap-2">
          <p className="font-semibold">The official version</p>
          <p className="text-[15.5px]">Always ride from the current official {p.discipline === "dressage" ? "test" : "pattern"}. The steps below are a member&rsquo;s own words to help you learn it.</p>
          <a href={p.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold">
            <Icon name="link" size={18} />Open the official page on {sourceDomainSafe(p.official_url)}
          </a>
        </Card>
      ) : (
        <p className="text-[15px] text-muted">This is a member&rsquo;s own exercise, not an official pattern.</p>
      )}

      <Practise title={p.title} steps={p.steps} />

      <section aria-labelledby="steps">
        <SectionTitle icon="steps" action={p.steps.length > 0 ? <ListenButton size="sm" text={p.steps.map((s, i) => `Step ${i + 1}. ${s}`).join(" ")} label="Listen to all" what="all the steps" /> : undefined}>
          <span id="steps">All steps</span>
        </SectionTitle>
        {p.steps.length === 0 ? <p className="text-muted">No steps yet.</p> : (
          <ol className="grid gap-2">
            {p.steps.map((s, i) => (
              <li key={i} className="flex gap-3 rounded-[12px] border border-line bg-card px-4 py-3">
                <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-soft text-[14px] font-semibold text-teal-dark">{i + 1}</span>
                <span className="long-text">{s}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {p.notes && (
        <section aria-labelledby="notes">
          <SectionTitle><span id="notes">Notes</span></SectionTitle>
          <p className="whitespace-pre-line long-text">{p.notes}</p>
        </section>
      )}

      {p.file_path && (
        <section aria-labelledby="file">
          <SectionTitle><span id="file">{p.mine && !p.file_shared ? "Your copy (only you can open it)" : "Diagram"}</span></SectionTitle>
          {file ? (
            <a href={file} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold">
              <Icon name="doc" size={18} />Open {p.file_name ?? "the file"}
            </a>
          ) : <p className="text-muted">The file can&rsquo;t be opened right now.</p>}
        </section>
      )}
    </div>
  );
}
