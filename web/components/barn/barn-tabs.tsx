import { BARN_SCREENS } from "@features/barn-manager";
import { Tabs } from "@core/ui";

const ITEMS = BARN_SCREENS.filter((s) => s.tab).map(({ key, href, label }) => ({ key, href, label }));
/** The screens a barn opens every day. The rest are one tap away on "All barn tools", which stays marked while one of them is open. */
export function BarnTabs({ current }: { current: string }) {
  return <Tabs label="Barn care" items={ITEMS} current={ITEMS.some((t) => t.key === current) ? current : "tools"} />;
}
