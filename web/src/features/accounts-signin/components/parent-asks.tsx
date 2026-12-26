import { Badge, Button, Card, ConfirmButton } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { answerParent } from "../actions/answer-parent";
import { endParentLink } from "../actions/end-parent-link";
import type { ParentLink } from "../domain/parent-links";
import { CareForm } from "./care-form";

/** Teens who say this member is their parent: the ones to answer, and the ones our team is checking. */
export function ParentAsks({ links }: { links: ParentLink[] }) {
  const waiting = links.filter((l) => l.i_am_parent && l.state !== "linked");
  if (waiting.length === 0) return null;
  return (
    <section aria-labelledby="asks" className="mb-6 grid gap-3">
      <h2 id="asks">Asking to connect</h2>
      <ul className="grid gap-3">{waiting.map((l) => <li key={l.id}><Card className="grid gap-3">
        <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{l.name}</span>{l.state === "checking" && <Badge tone="gold">Our team is checking</Badge>}</p>
        {l.state === "asked" ? (
          <CareForm action={answerParent} fields={{ id: l.id }}>
            <p><span>They say you are their parent or guardian. Once connected, you can see their messages, who they follow, and what they do here.</span></p>
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="sure" className="size-6 shrink-0" /><span>I&rsquo;m their parent or legal guardian, and I&rsquo;m 18 or older.</span></label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" name="answer" value="yes">Yes, connect us</Button>
              <Button type="submit" name="answer" value="no">I&rsquo;m not their parent</Button>
            </div>
          </CareForm>
        ) : (
          <CareForm action={endParentLink} fields={{ id: l.id, side: "parent" }}>
            <p className="text-muted">You said yes. We check every parent before anything opens, and we&rsquo;ll tell you both.</p>
            <ConfirmButton label="Take back my yes" confirmLabel="Tap again to take it back" className={buttonClass("secondary", "md")} aria={`Take back my yes ${l.name}`} />
          </CareForm>
        )}
      </Card></li>)}</ul>
    </section>
  );
}
