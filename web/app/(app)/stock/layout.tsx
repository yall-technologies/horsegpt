import type { ReactNode } from "react";
import { OutboxBar } from "@features/cattle-stock/server";

export default function StockLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <OutboxBar />
      {children}
    </>
  );
}
