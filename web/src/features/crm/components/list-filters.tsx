import Link from "next/link";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { listHref, OFF, type Filters } from "../domain/filters";
import { STAGES } from "../domain/stages";

const Pick = ({ href, on, children }: { href: string; on: boolean; children: string }) => (
  <li><Link href={href} aria-current={on ? "true" : undefined} className={buttonClass(on ? "primary" : "secondary", "sm")}>{on && <Icon name="check" size={18} />}{children}</Link></li>
);

/** Search, then the stage, follow-up and tag picks. Each pick is a link, so Back works. */
export function ListFilters({ page, f, tags, off }: { page: string; f: Filters; tags: string[]; off: number }) {
  return (
    <div className="grid gap-3">
      <form action="/crm" role="search" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="page" value={page} />
        {f.stage && <input type="hidden" name="stage" value={f.stage} />}
        {f.tag && <input type="hidden" name="tag" value={f.tag} />}
        {f.due && <input type="hidden" name="due" value="1" />}
        <div className="field min-w-0 flex-1 basis-48"><label htmlFor="q">Find by name, phone or email</label><input id="q" name="q" type="search" defaultValue={f.q} className="input min-h-12" /></div>
        <button type="submit" className={buttonClass("secondary", "sm")}>Search</button>
      </form>
      <ul aria-label="Stage" className="flex flex-wrap gap-2">
        <Pick href={listHref(page, f, { stage: null })} on={!f.stage}>Everyone</Pick>
        {STAGES.map((s) => <Pick key={s.code} href={listHref(page, f, { stage: s.code })} on={f.stage === s.code}>{s.name}</Pick>)}
      </ul>
      <ul aria-label="Follow-ups and tags" className="flex flex-wrap gap-2">
        <Pick href={listHref(page, f, { due: !f.due })} on={f.due}>Follow up now</Pick>
        {tags.map((t) => <Pick key={t} href={listHref(page, f, { tag: f.tag === t ? null : t })} on={f.tag === t}>{`Tag: ${t}`}</Pick>)}
        {(off > 0 || f.stage === OFF) && <Pick href={listHref(page, f, { stage: f.stage === OFF ? null : OFF })} on={f.stage === OFF}>Taken off the list</Pick>}
      </ul>
    </div>
  );
}
