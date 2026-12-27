import type { ReactNode } from "react";
import { readLiveFlag, type SwitchKey } from "@core/policy/live-flag";
import { EmptyState } from "./empty-state";

/** Shows an app's screen while its Admin switch is on. Off says so, and nothing saved is touched. The screen is only built when it is on. */
export async function AppSwitch({ on, name, children }: { on: SwitchKey; name: string; children: () => ReactNode | Promise<ReactNode> }) {
  if (await readLiveFlag(on)) return children();
  return <EmptyState icon="clock" title={`${name} is off right now`} body="Everything you saved is still here. It opens again as soon as it's switched on." />;
}
