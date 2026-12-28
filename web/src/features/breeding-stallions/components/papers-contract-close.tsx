import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { closeContract } from "../actions/close-contract";
import { NoteField } from "./note-field";

/** The mare's side turns it down; the stallion's side takes it back. */
export function ContractClose({ contractId, side, noteOk }: { contractId: string; side: "mare" | "stallion"; noteOk: boolean }) {
  const word = side === "mare" ? "Turn it down" : "Take it back";
  return (
    <Disclosure summary={word}>
      <ActionForm action={closeContract} submit={word} icon="close" variant="secondary" hidden={{ contract: contractId }}>
        <NoteField id="close-note" ok={noteOk} />
      </ActionForm>
    </Disclosure>
  );
}
