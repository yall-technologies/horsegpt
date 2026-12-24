// Pure part of the switch reader (unit-tested in tests/unit/switches.test.mjs).
export type Switches = {
  voice: boolean; camera: boolean; video: boolean; projects: boolean; memory: boolean;
  stopAi: boolean; pausePaidSignups: boolean; yearlyPlanFirst: boolean; phoneSignIn: boolean;
};
type Row = { key: string; enabled: boolean };

export function switchesFrom(switchRows: Row[], flagRows: Row[]): Switches {
  const sw = new Map(switchRows.map((r) => [r.key, r.enabled === true]));
  const fl = new Map(flagRows.map((r) => [r.key, r.enabled === true]));
  const on = (k: string) => sw.get(k) ?? true;   // chat switches default on (missing row = on)
  const flag = (k: string) => fl.get(k) ?? false; // billing flags default off
  return {
    voice: on("voice"), camera: on("camera"), video: on("video"), projects: on("projects"), memory: on("memory"),
    stopAi: flag("stop_ai"), pausePaidSignups: flag("pause_paid_signups"), yearlyPlanFirst: flag("yearly_plan_first"),
    phoneSignIn: fl.has("phone_signin") ? fl.get("phone_signin") === true : true,
  };
}

export const isVideoFile = (f: { type?: string; name: string }) =>
  (f.type ?? "").startsWith("video/") || /\.(mov|mp4|m4v|webm|avi|mkv|3gp)$/i.test(f.name);
