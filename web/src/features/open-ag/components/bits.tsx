import type { ReactNode } from "react";
import { AppSwitch } from "@core/ui/app-switch";

export const CARD = "grid content-start gap-2 rounded-[14px] border border-line bg-card px-4 py-3";
export const PAGE = "mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6";
export const LINK = "inline-flex min-h-12 items-center justify-self-start font-semibold underline long-text";
export const NotLoaded = () => <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>;
/** The Admin switch every Open Ag screen sits behind. */
export const Switched = ({ children }: { children: () => ReactNode | Promise<ReactNode> }) => <AppSwitch on="app_open_ag" name="Open Ag">{children}</AppSwitch>;
