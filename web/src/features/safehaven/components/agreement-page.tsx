import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { dollars } from "@core/forms/show";
import { PageHeader } from "@core/ui/page-header";
import { answerAgreement } from "../actions/answer-agreement";
import { FIELD } from "../config/limits";
import { loadAgreement } from "../services/load-agreement";
import { CARD, PAGE, Switched } from "./bits";

export const agreementMetadata: Metadata = { title: "Adoption agreement" };
type One = NonNullable<Awaited<ReturnType<typeof loadAgreement>>>;
const LINE = "text-muted";

function Stands({ one }: { one: One }) {
  const { a, state } = one;
  const on = one.day && <Day on={one.day} today={one.today} />;
  if (state === "yes") return <p className="font-semibold long-text"><span>Signed by</span> <span>{a.typed_name}</span> · {on}</p>;
  if (state === "no") return <p className="font-semibold"><span>The answer was no</span> · {on}</p>;
  if (state === "back") return <p className="font-semibold">This agreement was taken back. Nothing more is needed.</p>;
  return one.mine ? null : <p className="font-semibold">Waiting for an answer</p>;
}
async function Body({ id }: { id: string }) {
  const one = await loadAgreement(id);
  if (!one) notFound();
  const { a, mine, names } = one;
  return (
    <div className={PAGE}>
      <BackLink href={!mine && a.case_id ? `/rescue/office/${a.case_id}` : "/rescue/office"}>Back</BackLink>
      <PageHeader title="Adoption agreement" sub={a.horse_name} />
      <Stands one={one} />
      <section className="grid gap-2" aria-label="Who and how much">
        <p className="long-text"><span className={LINE}>From:</span> <span className="font-semibold">{names.get(a.owner_id)}</span></p>
        <p className="long-text"><span className={LINE}>Adopter:</span> <span className="font-semibold">{names.get(a.adopter_id ?? "") ?? "A member"}</span></p>
        {a.fee_cents !== null && <p><span className={LINE}>Adoption fee:</span> <span className="font-semibold">{dollars(a.fee_cents)}</span> · <span className={LINE}>No money moves here.</span></p>}
      </section>
      <section className="grid gap-2" aria-labelledby="terms"><h2 id="terms">What you both agree to</h2><p className={`${CARD} whitespace-pre-line long-text`}>{a.terms}</p></section>
      {mine && one.state === "waiting" && <section className="grid gap-3" aria-labelledby="answer"><h2 id="answer">Your answer</h2>
        <ActionForm action={answerAgreement} submit="Yes, I agree" hidden={{ id: a.id, yes: "1" }}>
          <Box label="Type your full name to say yes" htmlFor="typed-name" hint="The rescue sees this name, and you both keep a copy."><TextInput id="typed-name" name="typed_name" required maxLength={FIELD.name} autoComplete="name" /></Box>
        </ActionForm>
        <ActionForm action={answerAgreement} submit="No, thank you" variant="secondary" hidden={{ id: a.id }} />
      </section>}
    </div>
  );
}
export async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Switched>{() => <Body id={id} />}</Switched>;
}
