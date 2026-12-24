// Personal details and secrets that must never reach a log. Order matters: tokens first, then addresses, then numbers.
const RULES: [RegExp, string][] = [
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]"],
  [/\b(?:sk|rk|pk|whsec|sb_secret|sbp|ghp|gho|xox[a-z])_?[-_A-Za-z0-9]{12,}/g, "[key]"],
  [/\bBearer\s+\S+/gi, "Bearer [token]"],
  [/([?&](?:code|token|invite|key|secret|email|phone|q)=)[^&\s"']+/gi, "$1[hidden]"],
  [/(\/(?:join|claim|care-share|calendar-feed)\/)[^\s/?"']+/g, "$1[hidden]"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  // US and + numbers, never digits inside an id or a longer number.
  [/(?<![\w-])(?:\+\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?![\w-])/g, "[phone]"],
];

export const scrubLog = (text: string): string => RULES.reduce((s, [find, put]) => s.replace(find, put), text);
