"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

const CallVet = createContext<{ call: boolean; setChecklist: (call: boolean) => void }>({ call: false, setChecklist: () => {} });

/** Lets every box on the page know when the checklist or the latest foot check says to call the vet. */
export function CallVetProvider({ feet, children }: { feet: boolean; children: ReactNode }) {
  const [checklist, setChecklist] = useState(false);
  const value = useMemo(() => ({ call: feet || checklist, setChecklist }), [feet, checklist]);
  return <CallVet.Provider value={value}>{children}</CallVet.Provider>;
}
export const useCallVet = () => useContext(CallVet);
