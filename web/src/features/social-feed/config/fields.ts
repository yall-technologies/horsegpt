// Member fields a person can show or hide (format rule: which fields exist). Levels match social_field_settings.level.
// The starting level for every field is the Admin Studio default (social_audience_defaults 'person_page', Public).
export const MEMBER_FIELDS = [
  { key: "city", label: "Town" },
  { key: "residence_state", label: "State" },
  { key: "roles", label: "What I do (rider, trainer, owner…)" },
  { key: "competes_as", label: "Name I compete under" },
  { key: "photo", label: "Photo" },
  { key: "follower_list", label: "Followers and following counts" },
] as const;
export type MemberField = (typeof MEMBER_FIELDS)[number]["key"];

export const FIELD_LEVELS = [
  { value: "public", label: "Public" },
  { value: "members", label: "Members" },
  { value: "followers", label: "Followers" },
  { value: "owner", label: "Only me" },
] as const;
export type FieldLevel = (typeof FIELD_LEVELS)[number]["value"];
export const isFieldLevel = (v: unknown): v is FieldLevel => FIELD_LEVELS.some((l) => l.value === v);
export const isMemberField = (v: unknown): v is MemberField => MEMBER_FIELDS.some((f) => f.key === v);

// Default post audience choices (posts.audience values a member can start from).
export const POST_DEFAULTS = [
  { value: "everyone", label: "Everyone on HorseGPT" },
  { value: "followers", label: "My followers" },
  { value: "only_me", label: "Only me (drafts)" },
] as const;
export type PostDefault = (typeof POST_DEFAULTS)[number]["value"];
export const isPostDefault = (v: unknown): v is PostDefault => POST_DEFAULTS.some((p) => p.value === v);
