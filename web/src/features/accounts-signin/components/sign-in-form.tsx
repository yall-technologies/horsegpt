"use client";
import { useActionState } from "react";
import { signIn, type FormState } from "../actions/sign-in";
import { useT } from "@core/i18n/client";

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  const t = useT();
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      <div className="field">
        <label htmlFor="email">{t("auth.email")}</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input"
          defaultValue={state.fields?.email} aria-invalid={Boolean(state.error)} />
      </div>
      <div className="field">
        <label htmlFor="password">{t("auth.password")}</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input"
          aria-invalid={Boolean(state.error)} />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? t("auth.signingIn") : t("auth.signIn")}</button>
    </form>
  );
}
