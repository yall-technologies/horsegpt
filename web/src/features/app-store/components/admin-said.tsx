"use client";
import { createContext, useContext, useState, type ReactNode } from "react";

const Said = createContext<(message: string) => void>(() => {});
export const useSaid = () => useContext(Said);

/** Holds "saved" messages for the whole screen, so one stays up even when the thing it was about leaves the list. */
export function AdminSaid({ children }: { children: ReactNode }) {
  const [message, say] = useState("");
  return (
    <Said.Provider value={say}>
      {children}
      <div role="status" className="sticky bottom-3 z-10 mt-4">
        {message && <p className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok">{message}</p>}
      </div>
    </Said.Provider>
  );
}
