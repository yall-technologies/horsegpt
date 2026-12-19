import type { ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { appOn } from "../services/app-on";

// Wraps every My Horses screen: when the app is switched off in Admin Studio the screens pause; horses stay safe.
export async function MyHorsesGate({ children }: { children: ReactNode }) {
  if (await appOn()) return children;
  return (
    <div className="mx-auto max-w-[760px]">
      <EmptyState icon="horse" title="My Horses is paused" body="My Horses is paused by HorseGPT. Your horses are safe." />
    </div>
  );
}
