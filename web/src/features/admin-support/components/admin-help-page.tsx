import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { groupName, HELP_GROUP_NAMES } from "../domain/help-article";
import { requireAdmin } from "../server/admin";
import { allHelpArticles } from "../server/help-articles";
import { NotOnYet, Section } from "./bits";
import { HelpEditor } from "./help-editor";

export const adminHelpMetadata: Metadata = { title: "Help articles" };

export async function AdminHelp({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requireAdmin();
  const { edit } = await searchParams;
  const res = await allHelpArticles();
  const open = res.rows.find((r) => r.id === edit);
  return (
    <>
      <PageHeader title="Help articles" sub="What members and visitors read on the help page."
        action={<ButtonLink href="?edit=new#editor" variant="primary" icon="plus">Add an article</ButtonLink>} />
      {(open || edit === "new") && (
        <Section id="editor" title={open ? "Edit article" : "New article"} action={<Link href="?" className="inline-flex min-h-11 items-center font-semibold">Close</Link>}>
          <Card><HelpEditor key={edit} article={open} /></Card>
        </Section>
      )}
      {res.state === "error" ? <ErrorState title="Help articles didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Help articles" />
        : res.rows.length === 0 ? <EmptyState icon="help" title="No articles yet" body="Add the first one with the button above." />
        : HELP_GROUP_NAMES.map((name, i) => {
          const list = res.rows.filter((r) => groupName(r.area) === name);
          if (!list.length) return null;
          return (
            <Section key={name} id={`group-${i}`} title={name}>
              <ul className="grid gap-2">
                {list.map((r) => (
                  <li key={r.id}>
                    <Link href={`?edit=${r.id}#editor`} className="flex min-h-14 flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="long-text min-w-0 flex-1 font-semibold">{r.title}</span>
                      <Badge tone={r.published ? "ok" : "neutral"}>{r.published ? "Shown" : "Hidden"}</Badge>
                      <span className="font-semibold text-teal-dark">Edit</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          );
        })}
    </>
  );
}
