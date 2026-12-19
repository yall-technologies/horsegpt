import type { ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { appOn } from "../services/app-on";

// Wraps every Messages screen: when the app is switched off in Admin Studio the screens pause; nothing is deleted.
export async function MessagesGate({ children }: { children: ReactNode }) {
  if (await appOn()) return children;
  return (
    <div className="mx-auto max-w-[760px]">
      <EmptyState icon="envelope" title="Messages are paused" body="Messages are paused. Nothing was lost." />
    </div>
  );
}
