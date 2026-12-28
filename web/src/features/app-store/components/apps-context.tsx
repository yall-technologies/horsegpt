"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { noteAppOpened } from "../actions/note-app-opened";
import { pathIsOff } from "@core/switches/app-paths";
import { savePins } from "../actions/save-pins";
import { setAppChoice } from "../actions/set-app-choice";
import { movePin, picksOf, withPin } from "../domain/lists";
import type { AppPicks, StoreApp, StoreData } from "../domain/types";
import { usePhonePins } from "./use-phone-pins";

type AppsState = StoreData & {
  picks: AppPicks;
  /** What went wrong with the last pick, in plain words, or null. */
  note: string | null;
  isPinned: (key: string) => boolean;
  togglePin: (key: string) => void;
  shiftPin: (key: string, by: -1 | 1) => void;
  setHidden: (key: string, hidden: boolean) => void;
  setOnPage: (key: string, onPage: boolean) => void;
  opened: (key: string) => void;
  appByKey: (key: string) => StoreApp | undefined;
};

const NONE: StoreData = { apps: [], pinsMax: 0, recentMax: 0, reviewsOn: false, makingOn: false, listRead: false, fromAccount: true };
const nothing = () => {};
const AppsContext = createContext<AppsState>({
  ...NONE, picks: { pins: [], hidden: [], onPage: [] }, note: null, isPinned: () => false, togglePin: nothing, shiftPin: nothing,
  setHidden: nothing, setOnPage: nothing, opened: nothing, appByKey: () => undefined,
});
export const useApps = () => useContext(AppsContext);

const opened = (key: string) => { noteAppOpened(key).catch(nothing); };
const put = (list: readonly string[], key: string, on: boolean) => (on ? [...list.filter((k) => k !== key), key] : list.filter((k) => k !== key));

/** Holds the member's app list and picks for every signed-in screen. A pick shows at once and goes back if it can't be saved. */
export function AppsProvider({ data, off, children }: { data: StoreData; off: readonly string[]; children: ReactNode }) {
  const [seen, setSeen] = useState(data);
  const [picks, setPicks] = useState<AppPicks>(() => picksOf(data.apps));
  const [note, setNote] = useState<string | null>(null);
  if (seen !== data) { setSeen(data); setPicks(picksOf(data.apps)); }

  const change = useCallback((next: AppPicks, before: AppPicks, save: () => Promise<{ ok: boolean; error?: string }>): Promise<boolean> => {
    setPicks(next);
    setNote(null);
    const back = (error: string) => { setPicks(before); setNote(error); return false; };
    return save().then((r) => r.ok || back(r.error ?? "")).catch(() => back("You seem to be offline. That pick wasn't saved."));
  }, []);
  const setPins = useCallback((pins: string[]) => change({ ...picks, pins }, picks, () => savePins(pins)), [change, picks]);
  usePhonePins(data, setPins);

  const value = useMemo<AppsState>(() => {
    // The switches are read fresh on every page; the list is kept a few seconds. An app inside one that is off is off too.
    const apps = data.apps.map((a) => (a.isOn && !a.alwaysOn && pathIsOff(a.href, off) ? { ...a, isOn: false } : a));
    const byKey = new Map(apps.map((a) => [a.key, a]));
    return {
      ...data, apps, picks, note,
      isPinned: (key) => picks.pins.includes(key),
      togglePin: (key) => {
        const next = withPin(picks.pins, key, !picks.pins.includes(key), data.pinsMax);
        if (next) setPins(next);
        else setNote(`You can pin ${data.pinsMax} apps. Take one off first.`);
      },
      shiftPin: (key, by) => setPins(movePin(picks.pins, key, by)),
      setHidden: (key, hidden) => change({ ...picks, hidden: put(picks.hidden, key, hidden) }, picks, () => setAppChoice(key, { hidden })),
      setOnPage: (key, onPage) => change({ ...picks, onPage: put(picks.onPage, key, onPage) }, picks, () => setAppChoice(key, { onPage })),
      opened,
      appByKey: (key) => byKey.get(key),
    };
  }, [data, off, picks, note, setPins, change]);
  return <AppsContext.Provider value={value}>{children}</AppsContext.Provider>;
}
