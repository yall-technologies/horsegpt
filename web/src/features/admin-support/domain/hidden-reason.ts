// Things staff hid after a report: the kind and the reason in words a member can read.
const KIND: Record<string, string> = {
  profile: "Page", animal: "Horse", member: "Member", post: "Post", comment: "Comment", message: "Message", group: "Group",
  group_post: "Group post", group_message: "Group chat message", meet_profile: "Meet card", barn_announcement: "Barn announcement",
};
const REASON: Record<string, string> = {
  spam: "It looked like spam or a scam.",
  fake: "It looked fake, or like pretending to be someone else.",
  harassment: "It looked like bullying or harassment.",
  animal_welfare: "There was a worry about an animal's welfare.",
  minor: "It showed a child's name or details.",
  inappropriate: "It was rude or inappropriate.",
  other: "It broke another community rule.",
};
// The same list admin_second_look_decide knows how to un-hide.
const PUT_BACK = new Set(["profile", "animal", "post", "comment", "group", "group_post", "meet_profile", "barn_announcement"]);
const ROW_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const hiddenKind = (kind: string) => KIND[kind] ?? "Item";
export const hiddenReason = (code: string) => REASON[code] ?? "Staff decided it shouldn't be shown.";
export const canPutBack = (kind: string) => PUT_BACK.has(kind);
export const isRowId = (v: string) => ROW_ID.test(v);
