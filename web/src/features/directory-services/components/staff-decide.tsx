import { decide } from "../actions/staff-actions";
import { BizForm } from "./biz-form";
import { TextField } from "./fields";

/** Yes or no with a reason. The two are separate forms so a slip on one can't send the other. */
export function StaffDecide({ kind, id, yes, no, about }: { kind: "fix" | "word" | "paper" | "flag" | "sponsor"; id: string; yes?: string; no: string; about: string }) {
  const one = (answer: "yes" | "no", label: string) => (
    <BizForm action={decide} submit={label} hidden={{ kind, id, yes: answer }} variant={answer === "yes" ? "primary" : "secondary"} size="sm" after="done"><TextField label={`Why: ${label.toLowerCase()}`} aria-label={`Why: ${label.toLowerCase()}, ${about}`} name="reason" required minLength={3} maxLength={300} /></BizForm>
  );
  return <div className="grid gap-4 sm:grid-cols-2">{yes && one("yes", yes)}{one("no", no)}</div>;
}
