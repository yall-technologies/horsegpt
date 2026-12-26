import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { paths } from "../data/together";
import { finishedCount } from "../domain/together";

export async function PathsPage() {
  const list = await paths();
  return (
    <div className="mx-auto max-w-[760px]">
      <BackLink href="/learn" label="Learn" />
      <PageHeader title="Paths" sub="Courses in order, one after another."
        action={list.state === "ok" && list.rows.length > 0 ? <ButtonLink href="/learn/paths/new" variant="primary" icon="plus">Make a path</ButtonLink> : undefined} />
      {list.state === "missing" ? <NotOnYet what="Paths" />
        : list.state === "error" ? <LoadFailed what="paths" href="/learn/paths" />
        : list.rows.length === 0 ? <EmptyState title="No paths yet" body="Put two or more courses in order to make one." action={{ label: "Make a path", href: "/learn/paths/new" }} />
        : (
          <ul className="grid gap-3">
            {list.rows.map((p) => (
              <li key={p.id}>
                <Link href={`/learn/paths/${p.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                  <span className="font-bold long-text">{p.title}</span>
                  {p.about && <span className="line-clamp-3 text-[15px] text-muted long-text">{p.about}</span>}
                  <span className="text-[14px] text-muted long-text">{p.courses.length} course{p.courses.length === 1 ? "" : "s"} · {finishedCount(p.courses)} finished · by {p.author_name}</span>
                  {p.mine && <span><Badge tone="teal">{p.shared ? "Yours, shared" : "Yours, private"}</Badge></span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
