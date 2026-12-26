import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { isMissing } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { PassageNotes } from "@features/learn/server";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { isUuid } from "@/lib/learn-core";

type Chunk = { id: string; source_id: string; seq: number; heading: string | null; body: string };
type Book = { title: string; publisher: string | null; year: number | null; edition: string | null; url: string; in_force_from: string | null; in_force_to: string | null };

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** One rulebook passage, read as the signed-in member, with the passages before and after it. */
async function read(id: string) {
  const sb = await supabaseServer();
  const chunk = await sb.from("knowledge_chunks").select("id, source_id, seq, heading, body").eq("id", id).maybeSingle();
  if (chunk.error || !chunk.data) return { error: chunk.error };
  const row = chunk.data as Chunk;
  const near = () => sb.from("knowledge_chunks").select("id").eq("source_id", row.source_id);
  const [book, before, after] = await Promise.all([
    sb.from("knowledge_sources").select("title, publisher, year, edition, url, in_force_from, in_force_to").eq("id", row.source_id).maybeSingle(),
    near().lt("seq", row.seq).order("seq", { ascending: false }).limit(1),
    near().gt("seq", row.seq).order("seq", { ascending: true }).limit(1),
  ]);
  if (book.error || !book.data) return { error: book.error };
  return { chunk: row, book: book.data as Book, before: (before.data?.[0] as { id: string } | undefined)?.id, after: (after.data?.[0] as { id: string } | undefined)?.id };
}

export async function PassagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = isUuid(id) ? await read(id) : { error: null };
  if (!("chunk" in r) || !r.chunk) {
    return (
      <div className="mx-auto max-w-[720px]">
        <BackLink href="/rules" label="Rules" />
        {!r.error ? <EmptyState title="That passage isn't here" body="The book may have been replaced by a newer one." action={{ label: "Search the rules", href: "/rules" }} />
          : isMissing(r.error) ? <NotOnYet what="Rulebook passages" />
          : <LoadFailed what="this passage" href={`/rules/passage/${id}`} />}
      </div>
    );
  }
  const { chunk, book, before, after } = r;
  const facts = [book.publisher, book.year, book.edition && `${book.edition} edition`].filter(Boolean).join(", ");
  const dates = [book.in_force_from && `In force from ${day(book.in_force_from)}`, book.in_force_to && `${book.in_force_from ? "to" : "In force until"} ${day(book.in_force_to)}`].filter(Boolean).join(" ");
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <div>
        <BackLink href="/rules" label="Rules" />
        <PageHeader title={chunk.heading ?? "Rulebook passage"} sub={book.title} />
      </div>
      <article className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <p className="whitespace-pre-line long-text">{chunk.body}</p>
        <div className="grid gap-1 text-[14.5px] text-muted">
          {facts && <p>{facts}</p>}
          {dates && <p>{dates}</p>}
          <a href={book.url} target="_blank" rel="noopener noreferrer" className="tap-link justify-self-start">Open the rulebook</a>
        </div>
      </article>
      {(before || after) && (
        <nav aria-label="Passages in this book" className="flex flex-wrap justify-between gap-2">
          {before ? <Link href={`/rules/passage/${before}`} className="inline-flex min-h-12 items-center font-semibold">Previous passage</Link> : <span />}
          {after && <Link href={`/rules/passage/${after}`} className="inline-flex min-h-12 items-center font-semibold">Next passage</Link>}
        </nav>
      )}
      <PassageNotes chunkId={chunk.id} />
    </div>
  );
}
