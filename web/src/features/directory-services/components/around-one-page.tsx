import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { closeWant } from "../actions/close-want";
import { recommend } from "../actions/recommend";
import { isId } from "../data/form";
import { wants } from "../data/people";
import { pickBusiness } from "../services/pick-business";
import { placeText } from "../domain/words";
import { BizForm } from "./biz-form";
import { TextField } from "./fields";
import { BizFrame, Part, Quiet, Row } from "./frame";

const [FIND_MAX, NOTE_MAX] = [80, 500];
export async function AroundOnePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ find?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const w = isId(id) ? (await wants(id)).rows[0] : undefined;
  if (!w) notFound();
  const words = (q.find ?? "").trim().slice(0, FIND_MAX), found = await pickBusiness(words, { listings: true, state: w.state });
  return (
    <BizFrame title={w.what} sub={[w.who, placeText(w)].filter(Boolean).join(" · ")} back={{ href: "/directory/ask-around", label: "All questions" }}>
      {w.details && <p className="whitespace-pre-wrap long-text">{w.details}</p>}
      <Part id="answers" title="Recommended">
        {w.answers.length === 0 ? <Quiet>Nobody has answered yet.</Quiet> : (
          <ul className="grid gap-2">
            {w.answers.map((a) => (
              <Row key={a.id}>
                <div className="flex flex-wrap items-center gap-2"><Link href={`/profiles/${a.slug}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{a.name}</Link><Badge tone="teal">{a.votes} {a.votes === 1 ? "member" : "members"}</Badge></div>
                <p className="text-[15px] text-muted">{[placeText(a), a.stars && `${Number(a.stars).toFixed(1)} stars`].filter(Boolean).join(" · ")}</p>
                {a.owner_said && <p className="text-[14.5px] text-muted">One of these is from the business itself.</p>}
                {a.notes.map((n, i) => <p key={i} className="long-text">&ldquo;{n.note}&rdquo; <span className="text-muted">{n.who}</span></p>)}
              </Row>
            ))}
          </ul>
        )}
      </Part>
      {!w.closed && (
        <Part id="add" title="Recommend somebody">
          <form className="flex flex-wrap items-end gap-2" role="search"><TextField label="Find the business" name="find" defaultValue={words} maxLength={FIND_MAX} className="min-w-0 flex-1" /><Button type="submit">Find</Button></form>
          {words && (found.length === 0 ? <Quiet>No business by that name{w.state ? " in that state" : ""}. Try part of the name.</Quiet> : (
            <ul className="grid gap-2" aria-label="Businesses found">{found.map((f) => <Row key={f.key}><p className="long-text"><strong>{f.name}</strong> <span className="text-muted">{f.where}</span></p><BizForm action={recommend} submit="Recommend" label={`Recommend ${f.name}`} hidden={{ want: w.id, page: f.page, listing: f.listing }} size="sm" variant="secondary" after="done"><TextField label="Why" optional name="note" maxLength={NOTE_MAX} /></BizForm></Row>)}</ul>
          ))}
        </Part>
      )}
      {w.mine && !w.closed && <BizForm action={closeWant} submit="I found somebody" hidden={{ id: w.id }} variant="ghost" after="done" />}
    </BizFrame>
  );
}
