import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { Field, TextArea } from "@/components/care/fields";
import { closeContract } from "../actions/close-contract";
import { TEXT } from "../config/limits";

/** The mare's side turns it down; the stallion's side takes it back. */
export function ContractClose({ contractId, side }: { contractId: string; side: "mare" | "stallion" }) {
  const word = side === "mare" ? "Turn it down" : "Take it back";
  return (
    <Disclosure summary={word}>
      <ActionForm action={closeContract} submit={word} icon="close" variant="secondary" hidden={{ contract: contractId }}>
        <Field label="Note (optional)" htmlFor="close-note" hint="Leave it empty if the other person is under 18, and write to their parent.">
          <TextArea id="close-note" name="note" maxLength={TEXT.note} aria-describedby="close-note-hint" />
        </Field>
      </ActionForm>
    </Disclosure>
  );
}
