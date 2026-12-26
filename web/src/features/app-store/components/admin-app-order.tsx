"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { adminSaveOrder } from "../actions/admin-save-order";
import { iconNamed } from "../config/looks";
import type { AdminAppRow } from "../domain/admin-types";
import { AdminForm } from "./admin-form";
import { AppIcon } from "./app-icon";

const STEP = "grid h-12 w-12 place-items-center rounded-[12px] border border-control-line bg-card text-ink hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40";

export function AdminAppOrder({ apps }: { apps: AdminAppRow[] }) {
  const saved = apps.map((a) => a.app_key);
  const [draft, setDraft] = useState<string[] | null>(null);
  const order = draft ?? saved;
  const byKey = new Map(apps.map((a) => [a.app_key, a]));
  const moved = order.join() !== saved.join();
  const move = (from: number, to: number) => {
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    setDraft(next);
  };
  return (
    <div className="grid gap-4">
      <ol className="grid gap-2">
        {order.map((key, at) => {
          const app = byKey.get(key);
          if (!app) return null;
          return (
            <li key={key} className="flex flex-wrap items-center gap-2 rounded-[16px] border border-line bg-card p-3">
              <span className="num w-7 shrink-0 text-[14px] text-muted">{at + 1}</span>
              <AppIcon icon={iconNamed(app.icon)} tone={app.tone} />
              <span className="long-text min-w-0 flex-1 basis-32 font-semibold">{app.name}</span>
              <span className="ml-auto flex flex-wrap justify-end gap-2">
                <button type="button" className={STEP} disabled={at === 0} aria-label={`Move ${app.name} up`} onClick={() => move(at, at - 1)}>
                  <Icon name="chevronDown" size={22} className="rotate-180" />
                </button>
                <button type="button" className={STEP} disabled={at === order.length - 1} aria-label={`Move ${app.name} down`} onClick={() => move(at, at + 1)}>
                  <Icon name="chevronDown" size={22} />
                </button>
                <Button size="sm" disabled={at === 0} aria-label={`Move to top: ${app.name}`} onClick={() => move(at, 0)}>Move to top</Button>
              </span>
            </li>
          );
        })}
      </ol>
      {moved ? (
        <div className="rounded-[16px] border border-line bg-card p-4">
          <AdminForm action={adminSaveOrder} hidden={{ apps: order.join() }} submit="Save new order">
            <Button size="sm" className="justify-self-start" onClick={() => setDraft(null)}>Put it back how it was</Button>
          </AdminForm>
        </div>
      ) : (
        <div className="grid gap-2">
          <p className="text-muted">Move an app, then save.</p>
          <Button disabled>Save new order</Button>
        </div>
      )}
    </div>
  );
}
