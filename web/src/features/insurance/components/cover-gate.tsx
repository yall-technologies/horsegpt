import type { ReactNode } from "react";
import { AppSwitch } from "@core/ui/app-switch";

const NAME = "StableCover";
/** Both switches that hold insurance: the app's own, and Money's older one for policies. */
export function CoverGate({ children }: { children: () => ReactNode | Promise<ReactNode> }) {
  return <AppSwitch on="app_insurance" name={NAME}>{() => <AppSwitch on="money_policies" name={NAME}>{children}</AppSwitch>}</AppSwitch>;
}
