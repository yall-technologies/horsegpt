import "server-only";
import type { ReactNode } from "react";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui";
import { AppSwitch } from "@core/ui/app-switch";
import { todayIn } from "@/lib/care-dates";
import { myStore, type Store } from "../data/store";
import type { Setup } from "../domain/types";
import { CounterFrame, NotLoaded, type CounterTab } from "./counter-frame";

export type Ready = { shop: Store["shop"]; setup: Setup; userId: string; today: string; tz: string };
type Props = { tab: CounterTab; title: string; sub?: ReactNode; action?: ReactNode; children: (r: Ready) => ReactNode | Promise<ReactNode> };

async function Body({ tab, title, sub, action, children }: Props) {
  const [{ store, failed, userId }, tz] = await Promise.all([myStore(), getTz()]);
  const no = (words: ReactNode) => <CounterFrame tab={tab} title={title} sub={sub}>{words}</CounterFrame>;
  if (!userId) return no(<EmptyState icon="farm" title="Sign in to open your store" action={{ label: "Sign in", href: "/signin" }} />);
  if (failed) return no(<NotLoaded what="Your store" />);
  if (!store) return no(<EmptyState icon="farm" title="Open a shop first" body="CounterTop runs the counter of a shop: the register, house accounts, stock and deliveries." action={{ label: "Open a shop", href: "/shop/manage" }} />);
  if (!store.setup) return no(<EmptyState icon="settings" title="Set up your counter" body="Say your tax rate and how long buyers have to pay. Then the register, accounts and deliveries open." action={{ label: "Set it up", href: "/counter/setup" }} />);
  return <CounterFrame tab={tab} title={title} sub={sub ?? store.shop.name} action={action}>{await children({ shop: store.shop, setup: store.setup, userId, today: todayIn(tz), tz })}</CounterFrame>;
}
/** Opens a store screen for the person who runs the store, or says what is missing first. */
export const CounterGate = (p: Props) => <AppSwitch on="app_countertop" name="CounterTop">{() => <Body {...p} />}</AppSwitch>;
