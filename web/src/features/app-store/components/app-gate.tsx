"use client";
import { useEffect, type ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import { appOfPath } from "../config/screens";
import { useApps } from "./apps-context";

/** The screen, or a plain notice when Admin switched its app off. Also counts the open. */
export function AppGate({ path, children }: { path: string; children: ReactNode }) {
  const { appByKey, opened } = useApps();
  const key = appOfPath(path);
  const app = key ? appByKey(key) : undefined;
  const off = app !== undefined && !app.isOn;
  useEffect(() => { if (key && !off) opened(key); }, [key, off, opened]);
  if (!off) return children;
  return (
    <div className="mx-auto w-full max-w-[640px] p-4">
      <EmptyState icon={app.icon} title={`${app.name} is switched off`} body="We turned this app off for now. Nothing you saved is lost." action={{ label: "See all apps", href: "/apps" }} />
    </div>
  );
}
