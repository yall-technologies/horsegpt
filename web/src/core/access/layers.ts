// The three back-end layers (Kinnon, Dec 19): never one flat admin. One permission engine for all three.
// Plan only: the role tables named here do not exist yet; each app adds its capabilities as it is rebuilt
// (Phases 3 to 7), with a change file and undo held for his go.
import type { BackEndLayer } from "./types";

type LayerSpec = { readonly label: string; readonly who: string; readonly manages: string; readonly never: string };

export const BACK_END_LAYERS: Readonly<Record<BackEndLayer, LayerSpec>> = {
  platform: {
    label: "Admin Studio",
    who: "Kinnon and HorseGPT staff (owner, support, moderators)",
    manages: "Switches, plans and limits, Ollama pool and presets, prompts, App Store review queue, suspensions, reports, platform audit log",
    never: "Member passwords or keys; support view-as is read-only, time-limited, logged and masks lockbox, minor and payment fields",
  },
  workspace: {
    label: "Workspace back end",
    who: "Barn owners, event producers, directory businesses and creators, with their staff roles",
    manages: "Their own team, roles and settings inside records they own (barn, event, listing, lessons)",
    never: "Another workspace's records or anything platform-wide",
  },
  partner: {
    label: "Partner Studio",
    who: "First-party app admins and, later, Marketplace app and AI sellers",
    manages: "Their own listing, icon, version, installs, errors, revenue share and requested permissions",
    never: "Member data, other apps' data or platform secrets, unless a member grants a scoped permission at install",
  },
};

/** Planned database home of the matrix: rows edited on the admin panel, every change written to audit_log. */
export const ACCESS_TABLES_PLANNED = ["roles", "role_capabilities", "user_scope_roles"] as const;
