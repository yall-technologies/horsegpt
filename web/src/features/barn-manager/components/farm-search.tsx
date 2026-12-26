"use client";
import { pinFarm } from "../actions/pin-farm";
import { Finder } from "./finder";
import { RunButton, TapButton } from "./tap-button";

/** Find another ranch, to link with it or to keep it on your own list. */
export function FarmSearch({ barn, use, hide }: { barn: string; use: "link" | "pin"; hide?: readonly string[] }) {
  return (
    <Finder what="farms" label={use === "link" ? "Find a ranch to link" : "Find a ranch to pin"} hide={[barn, ...(hide ?? [])]}
      side={(f) => (use === "link" ? <TapButton act="linkAsk" args={{ barn, child: f.id }} label="Ask to link" aria={`Ask ${f.name} to link`} /> : <RunButton label="Pin it" icon="pin" aria={`Pin ${f.name}`} go={() => pinFarm(f.id)} />)} />
  );
}
