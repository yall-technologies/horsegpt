// Who can see a kind of horse detail. The values match the database check on horse_field_settings and
// visibility_defaults; the labels are what owners and admins read. Shared by the owner form and the admin page.
export const AUDIENCES = [
  { value: "public", label: "Everyone", hint: "Anyone who can see the horse" },
  { value: "members", label: "Members", hint: "Signed-in HorseGPT members who can see the horse" },
  { value: "team", label: "Team", hint: "Owners, people tied to the horse, the barn team and linked parents" },
  { value: "owner", label: "Only me", hint: "You, and a linked parent if you are under 18" },
] as const;
export type Audience = (typeof AUDIENCES)[number]["value"];
export const isAudience = (v: string): v is Audience => AUDIENCES.some((a) => a.value === v);
export const audienceLabel = (v: string) => AUDIENCES.find((a) => a.value === v)?.label ?? v;
