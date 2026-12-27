// The stand-in AI's summary for Today: one true sentence about the first date it was given, and one made up, which the app has to drop.
// null: these messages aren't asking for a summary.
export function daySummary(messages) {
  const said = JSON.stringify(messages ?? []);
  if (!said.includes("at the top of a horse person's day")) return null;
  const first = /1\. [^|]+\| ([^|]+?) \|/.exec(said)?.[1] ?? "This";
  const summary = [{ text: `${first} comes first.`, items: [1] }, { text: "Ninety nine horses need shoes: 99.", items: [1] }];
  return `Here you go:\n${JSON.stringify({ summary })}`;
}
