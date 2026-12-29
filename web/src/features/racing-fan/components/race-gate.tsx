import type { ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import { raceOn } from "../data/race-on";

/** Every Race picks and Fan games page sits inside this, so the app_racing_fan switch in Admin closes them all. */
export async function RaceGate({ children }: { children: ReactNode }) {
  if (await raceOn()) return children;
  return <EmptyState icon="clock" title="Race picks is switched off right now" body="Your picks, points and leagues are kept. Check back soon." />;
}
