import type { ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { appSwitch } from "@core/switches/app-switch";

/** Every Horses page obeys the app_my_horses switch in Admin. Tags and shared cards sit outside it, so a found horse still reaches its owner. */
export default async function HorsesLayout({ children }: { children: ReactNode }) {
  if (await appSwitch("app_my_horses")) return children;
  return <EmptyState icon="clock" title="My Horses is switched off right now" body="Your horses and everything saved on them are safe. Check back soon." />;
}
