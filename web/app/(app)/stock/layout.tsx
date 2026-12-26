import type { ReactNode } from "react";
import { StockFrame } from "@features/cattle-stock/server";

export default function StockLayout({ children }: { children: ReactNode }) {
  return <StockFrame>{children}</StockFrame>;
}
