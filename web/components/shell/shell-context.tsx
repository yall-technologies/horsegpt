"use client";
import { createContext, useContext } from "react";

export type ShellState = {
  openDrawer: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
};

export const ShellContext = createContext<ShellState>({
  openDrawer: () => {}, sidebarCollapsed: false, setSidebarCollapsed: () => {},
});

export const useShell = () => useContext(ShellContext);
