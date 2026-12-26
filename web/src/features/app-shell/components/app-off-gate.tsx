"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";

/** Every signed-in page passes through here: a page whose app is turned off in Admin shows this note instead. */
export function AppOffGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { offApps } = useShell();
  if (!pathIsOff(path, offApps)) return children;
  return <EmptyState icon="clock" title="This part is turned off right now" body="Everything you saved is safe. Please check back soon." />;
}
