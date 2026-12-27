import "server-only";
import type { ReactNode } from "react";
import { TzCookie } from "@/components/care/tz-cookie";
import { getTz } from "@core/config/tz";

/** Wraps the marketplace, shop and paper pages, so their dates follow the reader's own clock from the first visit. */
export async function ReaderZone({ children }: { children: ReactNode }) {
  return <><TzCookie current={await getTz()} />{children}</>;
}
