import { decide } from "../actions/decide";
import { BizForm } from "./biz-form";
import { TextField } from "./fields";

/** One reason, then yes or no. */
export function StaffDecide({ kind, id, yes, no, about }: { kind: "fix" | "word" | "paper" | "flag" | "sponsor"; id: string; yes?: string; no: string; about: string }) {
  return (
    <BizForm action={decide} submit={yes ?? no} hidden={{ kind, id, yes: yes ? "yes" : "no" }} also={yes ? { label: no, name: "yes", value: "no" } : undefined} variant={yes ? "primary" : "secondary"} size="sm" after="done">
      <TextField label="Why" aria-label={`Why, for ${about}`} name="reason" required minLength={3} maxLength={300} />
    </BizForm>
  );
}
