import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { SERVICE_KINDS, SERVICE_LABEL } from "@/components/directory/kinds";
import { isState } from "@core/config/states";
import { LoadFailed } from "@/components/social/states";
import { askAround } from "../actions/work-actions";
import { wants } from "../data/people";
import { bizSwitches } from "../data/switches";
import { dayText, placeText } from "../domain/words";
import { BizForm } from "./biz-form";
import { AreaField, PickField, StateField, TextField } from "./fields";
import { BizFrame, Fold, Quiet, Row } from "./frame";

/** "Who do you recommend?": ask everybody, and the names that come up most rise to the top. */
export async function AroundPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const [q, on] = await Promise.all([searchParams, bizSwitches()]);
  const state = q.state && isState(q.state) ? q.state : null;
  const list = on.wants ? await wants(null, state) : { rows: [], state: "ok" as const };
  return (
    <BizFrame title="Who do you recommend?" sub="Ask other members who they use and trust." back={{ href: "/directory", label: "Find a pro" }}>
      {!on.wants ? <Quiet>This is switched off right now.</Quiet> : (
        <>
          <Fold title="Ask a question" open={list.rows.length === 0}>
            <BizForm action={askAround} submit="Ask">
              <TextField label="Who are you looking for?" name="what" required maxLength={120} placeholder="A farrier for a sore-footed horse" />
              <AreaField label="More about it" optional name="details" maxLength={1000} />
              <PickField label="Kind" name="fits" options={SERVICE_KINDS} any="Any kind" />
              <div className="grid gap-3 sm:grid-cols-2"><TextField label="Town" optional name="city" maxLength={80} /><StateField /></div>
            </BizForm>
          </Fold>
          <form className="flex flex-wrap items-end gap-2"><StateField label="Show questions from" any="Every state" defaultValue={state} /><Button type="submit">Show</Button></form>
          {list.state === "error" ? <LoadFailed what="the questions" href="/directory/ask-around" /> : list.rows.length === 0 ? <Quiet>No open questions{state ? " in that state" : ""} yet.</Quiet> : (
            <ul className="grid gap-2" aria-label="Open questions">
              {list.rows.map((w) => (
                <Row key={w.id}>
                  <div className="flex flex-wrap items-center gap-2"><Link href={`/directory/ask-around/${w.id}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{w.what}</Link>{w.mine && <Badge tone="teal">Yours</Badge>}</div>
                  <p className="text-[15px] text-muted">{[w.who, w.fits && SERVICE_LABEL[w.fits], placeText(w), dayText(w.at)].filter(Boolean).join(" · ")}</p>
                  <p>{w.answers.length ? `${w.answers.length} recommended, most often ${w.answers[0]?.name}` : "Nobody has answered yet."}</p>
                </Row>
              ))}
            </ul>
          )}
        </>
      )}
    </BizFrame>
  );
}
