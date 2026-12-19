"use client";
import { useActionState } from "react";
import { setNewPassword, type ResetState } from "../actions/set-new-password";
import { useT } from "@/lib/i18n/client";

export function ResetForm() {
  const [s, action, pending] = useActionState<ResetState, FormData>(setNewPassword, {});
  const t = useT();
  return (
    <form action={action} className="grid gap-4" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="password">{t("auth.newPassword")}</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required className="input" aria-describedby="pw-hint" />
        <span className="hint" id="pw-hint">{t("auth.pwHint")}</span>
      </div>
      <div className="field">
        <label htmlFor="again">{t("auth.again")}</label>
        <input id="again" name="again" type="password" autoComplete="new-password" required className="input" />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? t("auth.saving") : t("auth.saveNew")}</button>
    </form>
  );
}
