import Link from "next/link";
import { Badge, Card, ErrorState } from "@core/ui";
import { listProducerRequests } from "../server/producer-requests";
import { decideProducerRequestAction } from "../services/decide-producer-request-action";
import { Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

/** Members waiting on staff before they can run events or take over an event page, with what they wrote. */
export async function ProducerRequests() {
  const { rows, state } = await listProducerRequests();
  return (
    <Section id="producers" title="People who want to run events" sub="Approving someone lets them make events and post official results. Approving an event claim puts that event on their producer page.">
      {state !== "ok" ? <ErrorState title="These requests can't be read right now" body="Reload to try again. Nothing was changed." />
        : !rows.length ? <p className="text-muted">None waiting.</p>
        : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="grid gap-3">
                  <h3 className="flex flex-wrap items-center gap-2 text-[17px] long-text">
                    {r.href ? <Link href={r.href} className="underline">{r.title}</Link> : r.title}
                    <Badge tone="gold">{r.kind === "event" ? "Says this event is theirs" : "Wants to run events"}</Badge>
                  </h3>
                  <p>Asked by {r.memberNo ? <Link href={`/members/${r.memberNo}`} className="underline">{r.who}</Link> : r.who}, {when(r.at)}</p>
                  {r.link && <p className="long-text"><a href={r.link} target="_blank" rel="noopener noreferrer nofollow" className="underline">{r.link}</a></p>}
                  {r.note && <p className="whitespace-pre-wrap text-[14.5px] long-text">They wrote: &ldquo;{r.note}&rdquo;</p>}
                  <ReasonForm action={decideProducerRequestAction} hidden={{ request: r.id, kind: r.kind }} idPrefix={`pr-${r.id}`}
                    reasonLabel="Your reason (saved in the audit log)" reasonHint="If you turn them down, they see this."
                    buttons={[
                      { value: "approve", label: "Approve", variant: "primary" },
                      { value: "reject", label: "Turn down", confirm: "Tap again to turn down" },
                    ]} />
                </Card>
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
