import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { CAP_LINE, CAP_LONG } from "../../config/caps";
import { BUTTON_KINDS, BUTTON_LABEL } from "../page-buttons";
import { pagePlus } from "../page-plus-data";
import { PageForm } from "../page-plus-forms";

export const pageExtrasMetadata: Metadata = { title: "Page buttons and notice board" };
const field = "grid gap-1 font-semibold";
const box = "grid gap-3 rounded-[16px] border border-line bg-card p-4";

// W38: the page owner's and page admins' tools for buttons and the notice board.
export async function PageExtrasScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, name").eq("slug", slug).maybeSingle();
  const me = await getMe();
  const back = <Link href={`/profiles/${slug}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page</Link>;
  const page = data as { id: string; name: string } | null;
  const p = page ? await pagePlus(page.id, me?.userId ?? null) : null;
  if (!page || !p?.manager) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="lock" title="Page managers only" body="Ask the page's owner to make you a page admin." /></div>;
  const k = { page: page.id, slug };
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      {back}<h1>{page.name}: buttons and notice board</h1>
      <section className={box}><h2>Buttons</h2>
        {p.buttons.map((b) => <PageForm key={b.id} {...k} what="remove_button" label={`Remove ${b.label}`} quiet><input type="hidden" name="item" value={b.id} /></PageForm>)}
        <PageForm {...k} what="button" label="Add button">
          <label className={field}>Kind<select name="kind" className="input min-h-12">{BUTTON_KINDS.map((x) => <option key={x} value={x}>{BUTTON_LABEL[x]}</option>)}</select></label>
          <label className={field}>Label<input name="label" required maxLength={CAP_LINE} className="input min-h-12" /></label>
          <label className={field}>Phone, email, address or https link<input name="target" maxLength={CAP_LINE} className="input min-h-12" /></label>
        </PageForm>
      </section>
      <section className={box}><h2>Notice board</h2>
        {p.bulletins.map((b) => <PageForm key={b.id} {...k} what="remove_bulletin" label={`Remove "${b.title}"`} quiet><input type="hidden" name="item" value={b.id} /></PageForm>)}
        <PageForm {...k} what="bulletin" label="Post notice">
          <label className={field}>Title<input name="title" required maxLength={CAP_LINE} className="input min-h-12" /></label>
          <label className={field}>Details<textarea name="body" rows={3} maxLength={CAP_LONG} className="input" /></label>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="pinned" value="1" className="size-5 accent-teal" />Pin to the top</label>
          <label className={field}>Take down on (optional)<input name="expires_at" type="datetime-local" className="input min-h-12" /></label>
        </PageForm>
      </section>
    </div>
  );
}
