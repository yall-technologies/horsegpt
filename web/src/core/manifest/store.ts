// App Store identity every mini-app carries (Kinnon, Dec 19). Names, taglines and pins are placeholders until
// each app works; approval records what he has checked off. Values live in scripts/blueprint/store.py and reach
// apps through the generated features/catalog.ts; this file is only the shape. Apple guideline 4.7.4 asks a host
// app for an index of its mini-apps with title, category, age rating, developer and universal link: these fields.

/** Quiet Barn squircle backgrounds only: teal, gold, cream, slate. No gradients, glass or transparency. */
export type QuietBarnHex = "#0B6E66" | "#F2C14E" | "#F8F4EA" | "#14201F";
export type StoreCategory = "AI & Search" | "Horses" | "Barn & Care" | "Events" | "Community" | "Business" | "Tools";
export type AgeRating = "4+" | "9+" | "13+" | "16+" | "18+";
export type DeveloperType = "first_party" | "third_party";
/** Phone features an app asks for on its install card, in plain words, before it can be pinned. */
export type AppPermission = "camera" | "photos" | "microphone" | "location" | "notifications" | "contacts" | "files";

export type Approval = "placeholder" | "semi_approved" | "approved";
export type AgeLockedSection = { readonly label: string; readonly ageRating: AgeRating };

export type StoreIdentity = {
  /** Real brandable name, at most 30 letters; short enough to sit under a dock icon. */
  readonly storeName: string;
  /** At most 30 letters (Apple subtitle length). */
  readonly tagline: string;
  readonly storeCategory: StoreCategory;
  /** What the pin shows (flat two-tone vector, no emoji). The drawn SVG goes at iconAsset. */
  readonly iconConcept: string;
  /** Path of the squircle SVG under web/public. Planned path until the icon is drawn. */
  readonly iconAsset: string;
  readonly iconBgHex: QuietBarnHex;
  readonly ageRating: AgeRating;
  readonly developerType: DeveloperType;
  readonly requiredPermissions: readonly AppPermission[];
  /** The app's home address; the same path works as a universal link. */
  readonly universalPath: string;
  readonly pinnableToSocial: boolean;
  /** true for built-in account and settings screens and internal plumbing. */
  readonly hiddenFromStore: boolean;
  /** Version shown in the mini-app index (Apple 4.7.4). "0.0.0" until the app is first released. */
  readonly version: string;
  /** One plain sentence for members (Apple 4.7.4). */
  readonly description: string;
  /** Kinnon's check-off. Only "approved" is final; the gate prints the count on every run. */
  readonly approval: Approval;
  /** A 13+ app a linked parent may turn on for an under-13 (settled minor rules). */
  readonly parentCanEnableUnder13: boolean;
  /** Parts rated above the app, each behind its own age lock (Apple 4.7.5), e.g. Meet at 18+. */
  readonly ageLockedSections: readonly AgeLockedSection[];
};
