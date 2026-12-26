"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";
import { appsAt, useApps } from "@features/app-store";

/** Every signed-in page passes through here: a page whose app is turned off in Admin shows this note instead. Counts the open too. */
export function AppOffGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { offApps } = useShell();
  const { appByKey, opened } = useApps();
  const off = pathIsOff(path, offApps);
  const app = appsAt(path).find((key) => appByKey(key));
  useEffect(() => { if (app && !off) opened(app); }, [app, off, opened]);
  if (!off) return children;
  return <EmptyState icon="clock" title="This part is turned off right now" body="Everything you saved is safe. Please check back soon." action={{ label: "See all apps", href: "/apps" }} />;
}
