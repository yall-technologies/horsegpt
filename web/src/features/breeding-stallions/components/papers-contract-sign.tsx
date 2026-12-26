import { ActionForm } from "@/components/breeding/action-form";
import { Section } from "@/components/breeding/bits";
import { signContract } from "../actions/sign-contract";
import { ContractClose } from "./papers-contract-close";
import { SignFields } from "./papers-sign-fields";

export function ContractSign({ contractId, noteOk }: { contractId: string; noteOk: boolean }) {
  return (
    <Section id="sign-h" title="Sign it" sub="Read the terms and the wording above first. It is not legal advice; have an attorney read it.">
      <ActionForm action={signContract} submit="Sign the contract" hidden={{ contract: contractId }}>
        <SignFields uid="sign" />
      </ActionForm>
      <ContractClose contractId={contractId} side="mare" noteOk={noteOk} />
    </Section>
  );
}
