/** What Admin can pick for each kind of AI job (settings ai_use_*). The database refuses anything else. */
const AI_USE_CHOICES = [
  { value: "own_first", label: "Our own computers first, then cloud" },
  { value: "own", label: "Our own computers only" },
  { value: "cloud_first", label: "Cloud first, then our own computers" },
  { value: "cloud", label: "Cloud only" },
  { value: "off", label: "No AI for this job" },
] as const;

/** The choices for a setting that is picked from a list; null for one that is typed. */
export const choicesFor = (key: string) => (key.startsWith("ai_use_") ? AI_USE_CHOICES : null);
