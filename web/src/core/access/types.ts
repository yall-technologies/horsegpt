// Shapes for the shared permission engine. Capabilities are declared by apps in manifest.ts; which roles hold
// them is data in the database (never `if role === ...` in screens). Checked on two gates: server.ts and RLS.
export type BackEndLayer = "platform" | "workspace" | "partner";

/** e.g. "barn:manage_team". Lowercase area and action; unique across all apps (scripts/manifest_check.py). */
export type CapabilityKey = `${string}:${string}`;

export type Capability = {
  readonly key: CapabilityKey;
  /** Plain words a barn owner reads on a toggle; raw keys are never shown. */
  readonly label: string;
  readonly layer: BackEndLayer;
};

/** A settings panel an app plugs into a layer's shared back-end shell, instead of its own dashboard. */
export type BackEndPanel = { readonly layer: BackEndLayer; readonly label: string; readonly route: string };
