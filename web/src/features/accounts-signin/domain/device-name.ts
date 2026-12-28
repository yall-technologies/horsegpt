// Turns what a browser says about itself into words a member knows, like "iPhone, Safari".
const DEVICES: [RegExp, string][] = [[/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows computer"], [/Macintosh|Mac OS X/, "Mac"], [/CrOS/, "Chromebook"], [/Linux/, "Linux computer"]];
// Order matters: Edge and Samsung also say Chrome, and Chrome also says Safari.
const BROWSERS: [RegExp, string][] = [[/Edg/, "Edge"], [/SamsungBrowser/, "Samsung Internet"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]];

const first = (list: [RegExp, string][], text: string) => list.find(([re]) => re.test(text))?.[1];

export function deviceName(agent: string): string {
  if (!agent || agent.startsWith("node")) return "Older sign-in (device not saved)";
  const parts = [first(DEVICES, agent), first(BROWSERS, agent)].filter(Boolean);
  return parts.length ? parts.join(", ") : "A device we don't recognize";
}
