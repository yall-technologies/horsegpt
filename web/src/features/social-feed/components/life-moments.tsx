import { ButtonLink } from "@core/ui/button";
import { lifeMoments } from "../data/moments";
import { momentLink, momentWords } from "../domain/moments";

/** Things from my own records worth a post. Offered here, never posted by themselves. */
export async function LifeMoments() {
  const { rows } = await lifeMoments();
  if (!rows.length) return null;
  return (
    <section aria-labelledby="life-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4"><h2 id="life-h" className="text-[17px]">Worth a post</h2>
      <ul className="grid gap-2">{rows.map((m) => <li key={`${m.kind}-${m.ref}`} className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 basis-48 long-text">{momentWords(m).title}</span><ButtonLink href={momentLink(m)} size="sm" icon="pencil">Write it</ButtonLink></li>)}</ul></section>
  );
}
