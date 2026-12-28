import "server-only";
import Link from "next/link";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Section } from "@/components/breeding/bits";
import { Field, TextArea } from "@/components/care/fields";
import { appSettings } from "@/lib/breeding/settings";
import type { Breeding } from "@/lib/data/breeding-types";
import { contractOnPaper } from "../actions/contract-on-paper";
import { sendContract } from "../actions/send-contract";
import { TEXT } from "../config/limits";
import { loadSeasons } from "../services/load-seasons";
import { regNumbers } from "../services/reg-numbers";
import { contractWords } from "../services/contract-words";
import { SignFields } from "./papers-sign-fields";
import { ContractTerms } from "./papers-terms";

/** The stallion's side sends a contract, or notes one signed on paper. With contracts off in Admin, only the paper note is offered. */
export async function ContractSend({ id, b }: { id: string; b: Breeding | null }) {
  const on = (await appSettings()).on("breeding_contracts_on");
  const ready = b?.booking_state === "accepted" && b.status !== "cancelled";
  const stallion = b?.stallion_animal_id;
  const [words, seasons, numbers] = on && ready && stallion ? await Promise.all([contractWords(stallion), loadSeasons(stallion), regNumbers([id])]) : ["", null, null];
  const season = seasons?.rows.find((s) => s.season_year === b?.season_year);
  return (
    <>
      <Section id="send-h" title="Send the contract">
        {!on ? (
          <p>Sending a contract to sign in the app is switched off right now. If you both signed on paper, you can note it below.</p>
        ) : !b ? (
          <p>This booking&apos;s details can&apos;t be opened from your account, so a contract can&apos;t be sent from here.</p>
        ) : !ready ? (
          <p>A contract can be sent once the booking is accepted. <Link href="/breeding/bookings">See bookings</Link>.</p>
        ) : (
          <>
            <ContractTerms terms={{
              season_year: b.season_year, method: b.method, bred_dates: b.bred_dates, mare: b.mare_name, mare_registry: numbers?.get(id)?.mare ?? null, recipient: null,
              stallion: b.stallion_name, stallion_registry: numbers?.get(id)?.stallion ?? null, fee_cents: b.fee_cents ?? season?.fee_cents,
              booking_fee_cents: season?.booking_fee_cents, chute_fee_cents: season?.chute_fee_cents, live_foal: season?.live_foal ?? false,
            }} />
            {seasons?.state === "error" && <p role="alert">The season&apos;s fees didn&apos;t load. Reload before you send it.</p>}
            <ActionForm action={sendContract} submit="Sign and send" hidden={{ booking: id }} resetOnSave={false}>
              <Field label="Contract wording" htmlFor="send-body">
                <TextArea id="send-body" name="body" defaultValue={words} maxLength={TEXT.contract} rows={14} required />
              </Field>
              <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="keep" defaultChecked className="h-5 w-5 shrink-0" /><span>Use this wording next time</span></label>
              <SignFields uid="send" />
            </ActionForm>
          </>
        )}
      </Section>
      <Disclosure summary="Signed on paper already">
        <ActionForm action={contractOnPaper} submit="Note it as signed" variant="secondary" hidden={{ booking: id }}>
          <p className="text-[15px] text-muted">Keep the signed copy yourself. This is not legal advice.</p>
          <SignFields uid="paper" />
        </ActionForm>
      </Disclosure>
    </>
  );
}
