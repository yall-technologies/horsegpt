import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select } from "@/components/care/fields";
import { EntryForm } from "../components/admin-lists/entry-form";
import { adminEntries } from "../data/admin-lists";
import { isRideList, LIST_LABEL } from "../domain/list-check";

export const adminListsMetadata: Metadata = { title: "Riding lists (admin)" };

/** Admin Riding lists: every built-in list the riding app offers. Members' own entries aren't shown or changed here. */
export async function AdminListsPage({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  if (!(await getMe())?.isAdmin) notFound();
  const picked = (await searchParams).list;
  const list = isRideList(picked) ? picked : "goal_type";
  const entries = await adminEntries(list);
  const next = entries.rows.reduce((top, e) => Math.max(top, e.position + 1), 0);
  return (
    <>
      <PageHeader title="Riding lists" sub="The choices the riding app offers. Every change goes in the audit log." />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="List" htmlFor="list" className="min-w-0 flex-1 basis-56">
          <Select id="list" name="list" defaultValue={list} key={list}>{Object.entries(LIST_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
        </Field>
        <Button type="submit">Show list</Button>
      </form>
      <section aria-labelledby="entries-h" className="grid gap-3">
        <h2 id="entries-h">{LIST_LABEL[list]}</h2>
        {entries.failed ? <ErrorState title="This list didn't load." body="Reload the page to try again." />
          : entries.rows.length === 0 ? <EmptyState title="Nothing in this list yet" body="Add the first entry below. Members see it as soon as it is on." />
            : entries.rows.map((e) => (
              <details key={`${list}-${e.key}`} className="rounded-[14px] border border-line bg-card px-4 py-2">
                <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-2">
                  <span className="long-text font-semibold">{e.label}</span>
                  <span className="text-[14.5px] text-muted">Position {e.position}</span>
                  <Badge tone={e.active ? "ok" : "neutral"}>{e.active ? "On" : "Off"}</Badge>
                </summary>
                <div className="py-3"><EntryForm list={list} entry={e} next={next} /></div>
              </details>
            ))}
      </section>
      {!entries.failed && (
        <section aria-labelledby="add-h" className="mt-6 grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <h2 id="add-h">Add an entry</h2>
          <EntryForm key={list} list={list} entry={null} next={next} />
        </section>
      )}
    </>
  );
}
