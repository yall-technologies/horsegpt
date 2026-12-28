"use client";
import { ruleHref } from "@features/admin-support";
import { ButtonLink } from "@core/ui/button";
import { adminSaveApp } from "../actions/admin-save-app";
import { adminSetSwitch } from "../actions/admin-set-switch";
import type { AdminAppRow } from "../domain/admin-types";
import { AdminAppChoices } from "./admin-app-choices";
import { AdminAppFields } from "./admin-app-fields";
import { AdminForm } from "./admin-form";

const CARD = "grid gap-3 rounded-[16px] border border-line bg-card p-4";

/** What staff can change about one app. Each form starts again when the saved values change. */
export function AdminAppForms({ app }: { app: AdminAppRow }) {
  const key = app.app_key;
  return (
    <div className="grid max-w-[640px] grid-cols-1 gap-6">
      <section className={CARD}>
        <h2>Name, look and place</h2>
        <AdminForm key={JSON.stringify(app)} action={adminSaveApp} hidden={{ key }} submit="Save changes">
          <AdminAppFields app={app} />
          <AdminAppChoices app={app} />
        </AdminForm>
      </section>
      <section className={CARD}>
        <h2>On or off</h2>
        {app.always_on ? <p className="text-muted">This app is always on. Members need it, so it can&rsquo;t be switched off.</p>
          : app.switch_key === null ? <p className="text-muted">This app has no switch yet.</p> : (
            <>
              <p className="font-semibold">{app.enabled ? "It is on now." : "It is off now."}</p>
              <p className="text-muted">When it is off, it leaves the Apps list and the menu, and its screens tell members it is switched off. Nothing they saved is lost.</p>
              <AdminForm key={String(app.enabled)} action={adminSetSwitch} submit={app.enabled ? "Turn off" : "Turn on"}
                hidden={{ key, switch: app.switch_key, enabled: app.enabled ? "false" : "true" }} />
            </>
          )}
      </section>
      {!app.always_on && app.switch_key !== null && (
        <section className={CARD}>
          <h2>Open it to a share of members first</h2>
          <p className="font-semibold">{app.some_only ? "It is on only for the members picked on its rule page." : <><span>Open to</span> <span className="num">{app.rollout_pct}%</span> <span>of members</span></>}</p>
          <p className="text-muted">The rest see it as switched off. Change who gets it on the rule page, where every change is kept.</p>
          <ButtonLink href={ruleHref({ source: "switch", rule_key: app.switch_key })} size="sm" className="justify-self-start">Change who gets it</ButtonLink>
        </section>
      )}
    </div>
  );
}
