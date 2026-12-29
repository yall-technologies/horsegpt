const HOW = [
  { tool: "Aisle TV screen", steps: "Open it on a tablet or laptop in the aisle. For a TV, open horsegpt.com/tv on the TV and connect it in Barn settings. Nobody signs in on the TV." },
  { tool: "Print the feed chart", steps: "One sheet with every horse and every feeding. With more than one location, pick the one to print." },
  { tool: "Print stall cards", steps: "One card per horse in big print, with photos of the feed. Tape it to the stall door and print a new one when the feed changes." },
  { tool: "Switch feeds slowly", steps: "Pick the horses, the new feed and the full amount. The board shows each day's mix until the switch is done." },
] as const;

/** What each feed board tool is for, tucked away until somebody asks. */
export function FeedHelp() {
  return (
    <details className="mt-6 max-w-3xl rounded-[16px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">How these tools work</summary>
      <dl className="grid gap-3 pb-4">
        {HOW.map((h) => <div key={h.tool}><dt className="font-semibold">{h.tool}</dt><dd className="text-muted">{h.steps}</dd></div>)}
      </dl>
    </details>
  );
}
