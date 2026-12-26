// A rule that sorts new tickets: reading the form, and saying the rule in plain words. Pure, unit tested.
export const RULE_TOPICS = ["account", "invite", "horses", "chat", "uploads", "plan", "data", "safety", "child_account", "problem", "other"];
export const WORDS_MAX = 40;
const WORD_MIN = 2;
const NAME_MIN = 2;
export const NAME_MAX = 80;
const LABEL_MIN = 2;
export const RULE_LABEL_MAX = 40;
export const ORDER_MAX = 9999;

export type SortRule = {
  name: string; topics: string[]; words: string[]; about_child: boolean | null; set_urgency: string;
  assign_to: string; add_label: string; sort: number; active: boolean;
};
export type RuleTyped = { name: string; topics: string[]; words: string; child: string; urgency: string; who: string; label: string; order: string; active: boolean };

export function parseRule(t: RuleTyped): { rule: SortRule } | { error: string } {
  const name = t.name.trim();
  const words = [...new Set(t.words.split(/[,\n]/).map((w) => w.trim().toLowerCase()).filter(Boolean))];
  const label = t.label.trim().toLowerCase();
  const order = Number(t.order.trim());
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { error: `Give the rule a name of ${NAME_MIN} to ${NAME_MAX} letters.` };
  if (words.some((w) => w.length < WORD_MIN)) return { error: `Each word needs at least ${WORD_MIN} letters.` };
  if (words.length > WORDS_MAX) return { error: `Use ${WORDS_MAX} words at most.` };
  if (label && (label.length < LABEL_MIN || label.length > RULE_LABEL_MAX)) return { error: `The label needs ${LABEL_MIN} to ${RULE_LABEL_MAX} letters.` };
  if (!t.order.trim() || !Number.isInteger(order) || order < 0 || order > ORDER_MAX) return { error: `Type the order as a whole number from 0 to ${ORDER_MAX}.` };
  if (t.topics.some((x) => !RULE_TOPICS.includes(x)) || !["", "yes", "no"].includes(t.child) || !["", "normal", "high", "urgent"].includes(t.urgency)) {
    return { error: "Reload the page and try again." };
  }
  if (!t.urgency && !t.who && !label) return { error: "Say what the rule does: how urgent, a label, or who gets it." };
  return { rule: { name, topics: t.topics, words, about_child: t.child ? t.child === "yes" : null, set_urgency: t.urgency, assign_to: t.who, add_label: label, sort: order, active: t.active } };
}

type Shown = { topics: string[]; words: string[]; about_child: boolean | null; set_urgency: string | null; assign_name: string | null; add_label: string | null };

export function ruleWords(r: Shown, topicWord: (code: string) => string): { when: string; then: string } {
  const when = [
    r.topics.length ? `the topic is ${r.topics.map(topicWord).join(" or ")}` : "",
    r.words.length ? `it says ${r.words.join(" or ")}` : "",
    r.about_child === true ? "it is about a child" : r.about_child === false ? "it is not about a child" : "",
  ].filter(Boolean);
  const then = [
    r.set_urgency === "urgent" ? "mark it urgent" : r.set_urgency === "high" ? "mark it high" : "",
    r.add_label ? `add the label ${r.add_label}` : "",
    r.assign_name ? `give it to ${r.assign_name}` : "",
  ].filter(Boolean);
  return { when: when.length ? `When ${when.join(", and ")}` : "Every new ticket", then: then.length ? then.join(", ") : "nothing changes" };
}
