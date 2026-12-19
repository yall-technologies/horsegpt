"use client";
import { useActionState } from "react";
import { requestReset, type ForgotState } from "../actions/request-reset";
import { useT } from "@/lib/i18n/client";

export function ForgotForm() {
  const [s, action, pending] = useActionState<ForgotState, FormData>(requestReset, {});
  const t = useT();
  if (s.sent)
    return (
      <p role="status" className="long-text">
        {t("auth.resetSent", { email: s.email ?? "" })}
      </p>
    );
  return (
    <form action={action} className="grid gap-4" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="email">{t("auth.accountEmail")}</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={s.email} />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? t("auth.sending") : t("auth.sendReset")}</button>
    </form>
  );
}
