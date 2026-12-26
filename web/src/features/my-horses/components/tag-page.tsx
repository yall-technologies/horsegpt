import type { ReactNode } from "react";
import { Icon, Photo } from "@core/ui";
import { Logo } from "@core/ui/logo";
import { callLink, looksLike, tagToken } from "../domain/tag-view";
import { openTag } from "../services/open-tag";
import { AlertNotice } from "./alert-notice";
import { FinderForm } from "./finder-form";

const call = "flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 font-semibold text-ink no-underline hover:text-ink";

function Frame({ children }: { children: ReactNode }) {
  return <main id="main" className="mx-auto grid min-h-dvh max-w-[560px] content-start gap-6 bg-main px-5 pb-12 pt-6"><Logo />{children}</main>;
}

/** The page a scanned halter tag opens, for anyone, with or without an account. */
export async function TagPage({ params }: { params: Promise<{ token: string }> }) {
  const token = tagToken((await params).token);
  const found = token ? await openTag(token) : null;
  if (found === "down") return <Frame><h1>This tag didn&rsquo;t load</h1><p role="alert">Check your signal and open it again.</p></Frame>;
  if (!token || !found) return <Frame><h1>This tag isn&rsquo;t in use</h1><p>The owner switched it off or replaced it. If the horse needs help now, call a local vet or the sheriff&rsquo;s office.</p></Frame>;
  const { view: h, photoUrl } = found;
  const name = h.barn_name || h.name;
  const looks = looksLike(h);
  return (
    <Frame>
      {h.alert && <AlertNotice alert={h.alert} name={name} />}
      <header className="grid gap-3">
        <Photo src={photoUrl} alt={`Photo of ${name}`} className="aspect-[4/3] w-full rounded-[16px] object-cover" />
        <h1 className="long-text">{name}</h1>
        {name !== h.name && <p className="long-text">{h.name}</p>}
        {looks && <p className="long-text">{looks}</p>}
        {h.markings && <p className="long-text"><span className="font-semibold">Markings: </span>{h.markings}</p>}
      </header>
      {h.note && <section aria-labelledby="tag-notes" className="grid gap-1"><h2 id="tag-notes">Know this first</h2><p className="long-text whitespace-pre-wrap" data-testid="tag-note">{h.note}</p></section>}
      {h.contacts.length + h.vets.length > 0 && (
        <section aria-labelledby="tag-call" className="grid gap-2">
          <h2 id="tag-call">Call</h2>
          {h.contacts.map((c) => <a key={c.phone + c.name} href={callLink(c.phone)} className={call}><Icon name="user" /><span className="long-text min-w-0">{c.name}{c.relation && ` (${c.relation})`}<span className="block font-normal tabular-nums">{c.phone}</span></span></a>)}
          {h.vets.map((v) => v.phone && <a key={v.phone + v.name} href={callLink(v.phone)} className={call}><Icon name="user" /><span className="long-text min-w-0">Vet: {v.name}<span className="block font-normal tabular-nums">{v.phone}</span></span></a>)}
        </section>
      )}
      <section aria-labelledby="tag-tell" className="grid gap-3">
        <h2 id="tag-tell">Leave the owner a note</h2>
        <FinderForm token={token} name={name} />
      </section>
    </Frame>
  );
}
