"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

const CallVet = createContext<{ call: boolean; feetRead: boolean; setChecklist: (call: boolean) => void }>({ call: false, feetRead: true, setChecklist: () => {} });

/** Lets every box on the page know when the checklist or the latest foot check says to call the vet, and when the foot checks didn't load. */
export function CallVetProvider({ feet, feetRead, children }: { feet: boolean; feetRead: boolean; children: ReactNode }) {
  const [checklist, setChecklist] = useState(false);
  const value = useMemo(() => ({ call: feet || checklist, feetRead, setChecklist }), [feet, feetRead, checklist]);
  return <CallVet.Provider value={value}>{children}</CallVet.Provider>;
}
export const useCallVet = () => useContext(CallVet);
