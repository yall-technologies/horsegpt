"use client";
import { createContext, useContext } from "react";

export type ShellUser = {
  firstName: string;
  lastName: string;
  handle: string;
  unread: number;
};

export type ShellState = {
  openDrawer: () => void;
  openAppsDock: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  // Opens the "Send feedback" sheet; null when this build has no feedback button.
  openFeedback: (() => void) | null;
  user: ShellUser | null;
};

export const ShellContext = createContext<ShellState>({
  openDrawer: () => {},
  openAppsDock: () => {},
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  openFeedback: null,
  user: null,
});

export const useShell = () => useContext(ShellContext);
