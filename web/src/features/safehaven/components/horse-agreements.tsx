import Link from "next/link";
import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Facts } from "@/components/land/facts";
import { dollarBox, dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { sendAgreement } from "../actions/send-agreement";
import { takeBack } from "../actions/take-back";
import { FIELD } from "../config/limits";
import { agreementState } from "../domain/case-state";
import type { OneHorse } from "../services/load-horse";
import { CARD } from "./bits";

export const ANSWER = { yes: "Said yes", no: "Said no", back: "Taken back", waiting: "Waiting for an answer" } as const;
const GONE: readonly string[] = ["adopted", "passed"];
/** The adoption agreements for a horse, and the form that sends one. Only the owner or a farm manager sends or takes one back. */
export function HorseAgreements({ one }: { one: OneHorse }) {
  const { h, agreements } = one, maySend = one.runs && !GONE.includes(h.stage);
  if (!agreements.length && !maySend) return null;
  return (
    <section className="grid gap-3" aria-labelledby="agreements"><h2 id="agreements">Adoption agreements</h2>
      {agreements.length > 0 && <ul className="grid gap-3">{agreements.map((a) => (
        <li key={a.id} className={CARD}>
          <p className="font-semibold long-text">{one.names.get(a.adopter_id ?? "") ?? "A member"}</p>
          <p className="text-[15px] text-muted"><Facts parts={[ANSWER[agreementState(a)], a.fee_cents !== null && dollars(a.fee_cents)]} /></p>
          <Link href={`/rescue/office/agreements/${a.id}`} className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Read it</Link>
          {one.runs && agreementState(a) === "waiting" && <ActionForm action={takeBack} submit="Take it back" variant="secondary" hidden={{ id: a.id }} />}
        </li>
      ))}</ul>}
      {maySend && <MoreBox title="Send an adoption agreement">
        <ActionForm action={sendAgreement} submit="Send it" hidden={{ case_id: h.id }} className="gap-4">
          <p>The adopter reads it and says yes with their typed name, or no. Sending a new one takes back one that&apos;s still waiting.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Box label="Adopter's @name on HorseGPT" htmlFor="agree-who"><TextInput id="agree-who" name="handle" required maxLength={FIELD.handle} autoCapitalize="none" autoComplete="off" /></Box>
            <Box label="Adoption fee" htmlFor="agree-fee" hint="No money moves here."><TextInput id="agree-fee" name="fee" inputMode="decimal" defaultValue={dollarBox(h.fee_cents)} /></Box>
          </div>
          <Box label="What you both agree to" htmlFor="agree-terms" hint="These words are a place to start, not legal advice. Change them to fit, and ask a lawyer if you're not sure."><TextArea id="agree-terms" name="terms" required rows={10} maxLength={FIELD.terms} defaultValue={one.terms} /></Box>
        </ActionForm>
      </MoreBox>}
    </section>
  );
}
