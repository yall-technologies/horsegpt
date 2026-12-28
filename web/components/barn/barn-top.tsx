import { BarnWaiting } from "@features/barn-manager/server";
import { BarnTabs } from "./barn-tabs";

/** The barn's tabs, and under them the work this phone is still holding. Barn screens inside the feature get both from their frame. */
export function BarnTop({ current }: { current: string }) {
  return <><BarnTabs current={current} /><BarnWaiting /></>;
}
