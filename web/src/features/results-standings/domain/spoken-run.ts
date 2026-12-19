// W13 (RS-12, voice loop): turn a spoken or typed sentence about one run into form fields, and the words to read
// back before anything is saved. Example: "Dash, 15.2 at the Friday jackpot, 3rd in the 2D, won 450 dollars".
// Nothing is guessed beyond what was said; every field stays editable and the member presses Save.
export type SpokenRun = { horse: string; time: string; event: string; place: string; division: string; money: string };

const WORD_PLACE: Record<string, string> = { first: "1", won: "1", second: "2", third: "3", fourth: "4", fifth: "5", sixth: "6" };
const pick = (s: string, re: RegExp) => re.exec(s)?.[1]?.trim() ?? "";

export function parseSpokenRun(said: string): SpokenRun {
  const s = said.replace(/\s+/g, " ").trim();
  const time = pick(s, /\b(\d{1,3}\.\d{1,3})\b/) || (/\b(no time|NT)\b/i.test(s) ? "NT" : "");
  const placeNum = pick(s, /\b(\d{1,2})(?:st|nd|rd|th)\b/i);
  const placeWord = pick(s, /\b(first|second|third|fourth|fifth|sixth)\b/i).toLowerCase();
  const division = pick(s, /\b(?:the\s)?([1-6])\s?-?\s?d\b/i);
  const money = pick(s, /\$\s?(\d[\d,]*(?:\.\d{2})?)/) || pick(s, /\b(\d[\d,]*)\s?(?:dollars|bucks)\b/i);
  const event = pick(s, /\bat (?:the )?(.+?)(?:,| in the | in | for | won |\.$|$)/i);
  const horse = s.split(/,|\s(?=\d)|\s(?:ran|at|placed|was|won|nt|no time|first|second|third|fourth|fifth|sixth)\b/i)[0]?.trim() ?? "";
  return {
    horse, time, event, division: division ? `${division}D` : "", money: money.replace(/,/g, ""),
    place: placeNum || WORD_PLACE[placeWord] || "",
  };
}

/** The read-back sentence, only with what was heard. */
export function readBack(r: SpokenRun): string {
  const parts = [
    r.horse && `Horse ${r.horse}`, r.time && `time ${r.time}`, r.event && `at ${r.event}`,
    r.place && `placed ${r.place}`, r.division && `in the ${r.division}`, r.money && `won ${r.money} dollars`,
  ].filter(Boolean);
  return parts.length ? `I heard: ${parts.join(", ")}. Check it, then save.` : "I didn't catch a run. Try again or type it.";
}
