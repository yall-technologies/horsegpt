"use client";
import { useMemo, useState } from "react";
import { Icon } from "@core/ui/icons";
import { findApps, grouped, listed, pinned, recent } from "../domain/lists";
import { useApps } from "./apps-context";
import { AppLine } from "./app-line";
import { AppTiles } from "./app-tiles";

const ICON = 20;

/** Search, pinned apps, the ones opened lately, then every app by kind. The Apps page and the pull-up Apps sheet are both this. */
export function AppBrowser({ onOpen, showRecent }: { onOpen?: () => void; showRecent?: boolean }) {
  const { apps, picks, note, recentMax } = useApps();
  const [words, setWords] = useState("");
  const looking = words.trim().length > 0;
  const shown = useMemo(() => listed(apps).filter((a) => !picks.hidden.includes(a.key)), [apps, picks.hidden]);
  const found = useMemo(() => findApps(apps, words), [apps, words]);
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex h-12 items-center gap-2.5 rounded-full border border-control-line bg-card pl-4 pr-1 focus-within:border-teal">
        <Icon name="search" size={ICON} className="shrink-0 text-muted" />
        <input type="search" data-dock-focus value={words} onChange={(e) => setWords(e.target.value)} placeholder="Find an app" aria-label="Find an app"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
        {looking && <button type="button" onClick={() => setWords("")} aria-label="Clear" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-soft"><Icon name="close" size={ICON} /></button>}
      </div>
      {note && <p role="alert" className="notice">{note}</p>}
      {looking ? (
        found.length ? <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{found.map((a) => <AppLine key={a.key} app={a} onOpen={onOpen} />)}</ul>
          : <p role="status" className="py-6 text-center text-muted">No app matches that. Try another word.</p>
      ) : (
        <>
          <AppTiles title="Pinned" apps={pinned(apps, picks)} onOpen={onOpen} />
          {showRecent && <AppTiles title="Opened lately" apps={recent(apps, recentMax)} onOpen={onOpen} />}
          {grouped(shown).map((g) => (
            <section key={g.category} aria-label={g.category}>
              <h2 className="mb-2 text-[15px] font-semibold text-muted">{g.category}</h2>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{g.apps.map((a) => <AppLine key={a.key} app={a} onOpen={onOpen} />)}</ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
