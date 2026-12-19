export type Source = { label: string; href: string; checked?: string };
export type FirstAidTopic = {
  slug: string; title: string; short: string; icon: "alert" | "heart" | "sun" | "help" | "shield";
  /** The top line, for emergencies: do this first. */
  first?: string;
  doNow: string[];
  dont: string[];
  /** Red flags: call the vet now if any is true. */
  callVet: string[];
  tellVet: string[];
  /** Extra sections, for example wounds by body part. */
  parts?: { title: string; lines: string[] }[];
  afterward?: string[];
  sources: Source[];
  /** Plain words on how well the sources back this guide. */
  sourceNote: string;
};
