import { Badge, Card, ErrorState } from "@core/ui";
import { listScamSigns, type ScamSign } from "../server/scam-signs";
import { scamSignAction } from "../services/scam-sign-action";
import { Section } from "./bits";
import { ReasonForm } from "./reason-form";

const KIND: Record<ScamSign["kind"], string> = { words: "Words", link: "Link", built_in: "Built in" };

/** What the scam check looks for, and the form to add to it. */
export async function ScamSigns() {
  const { rows, state } = await listScamSigns();
  return (
    <Section id="scam-signs" title="What the scam check looks for"
      sub="An ad with one of these comes to the list above; nothing is taken down by itself. In private messages only the person who gets the message sees the warning.">
      {state !== "ok" ? <ErrorState title="The list can't be read right now" body="Reload to try again. The check itself keeps working." /> : (
        <details>
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">See and change the {rows.length} signs</summary>
          <ul className="mt-2 grid gap-2">
            {rows.map((s) => (
              <li key={s.id}>
                <Card className="grid gap-2">
                  <p className="flex flex-wrap items-center gap-2"><Badge>{KIND[s.kind]}</Badge><span className="font-semibold long-text">{s.sign}</span>{!s.is_on && <Badge tone="warn">Off</Badge>}</p>
                  <p className="text-[15px] long-text">{s.why}</p>
                  <details>
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">{s.is_on ? "Switch it off" : "Switch it on"}<span className="sr-only">: {s.sign}</span></summary>
                    <ReasonForm action={scamSignAction} hidden={{ id: s.id }} idPrefix={`sign-${s.id}`} buttons={[s.is_on ? { value: "off", label: "Switch off" } : { value: "on", label: "Switch on" }]} />
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">Add a sign</summary>
        <ReasonForm action={scamSignAction} hidden={{}} idPrefix="sign-new" buttons={[{ value: "add", label: "Add it" }]}>
          <div className="field">
            <label htmlFor="sign-kind">What kind?</label>
            <select id="sign-kind" name="kind" className="input"><option value="words">Words</option><option value="link">Web address</option></select>
          </div>
          <div className="field"><label htmlFor="sign-text">The words or the address</label><input id="sign-text" name="sign" className="input" required minLength={3} maxLength={80} /></div>
          <div className="field"><label htmlFor="sign-why">What the member reads</label><input id="sign-why" name="why" className="input" required minLength={5} maxLength={200} placeholder="Asks for gift cards. No real seller is paid that way." /></div>
        </ReasonForm>
      </details>
    </Section>
  );
}
