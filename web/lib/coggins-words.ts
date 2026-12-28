// What the words of a Coggins result say, in English or Spanish. The only reader: scans, the gate and the health pages all ask it.
export type CogginsResult = "negative" | "positive" | "";
/** Lower case with the accents off, so "salió" and "salio" read the same however they were typed. */
const flat = (v: string | null | undefined) => String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'");
/** No answer yet, or none that can be trusted, in English or Spanish: never read as negative. */
const UNSURE = /inconclusive|indeterminate|equivocal|undetermined|uncertain|unclear|suspect|pending|invalid|\bno (result|test)|retest|\bnot tested|no concluyente|inconclus|indeterminad|dudos|sospech|pendiente|\bpossib|\bposib|\bprobab/;
/** A guess or a hope, or still waiting: "should be neg", "tal vez negativo", "aún no: negativo". */
const HOPED = /\?|\bprob\b|\bshould\b|\bhop(e|ing)|\bawait|\bwaiting|\bmaybe\b|\bmay be\b|\bmight\b|\bexpect|\bassum|\bpresum|\blikely\b|\bthink\b|\bnot yet\b|\btal vez\b|\bquiza|\besper|\ba lo mejor\b|\bdeb(e|eria)\b|\bcreo\b|\baun\b|\btodavia\b/;
/** "Not negative" and "no salió positivo" only say what it isn't, so they count for neither. */
const TURNED_ROUND = /\b(not|non|no|never|nunca|(is|are|was|were|has|have|had|do|does|did|ca|could|would|should|wo|ai)n'?t)[\s-]+((a|as|really|es|fue|esta|era|ha|sale|salio|salido|da|dio|dado|resulto|resultado|sido|be|been|come|came|back|test|tested)\s+){0,3}(neg|pos)[a-z]*/g;
const NON_REACTIVE = /\b(non|not|no|un)[\s-]*((es|fue|esta)\s+)?reactiv[eoa]s?\b/g;
const SAYS_POSITIVE = /\bpos\b|\bposit|\bpos[aeo]?tiv|positiv[eoa]|\breactiv[eoa]s?\b/;
/** The result a paper's words give, in English or Spanish. A slip such as "positve" or "posative" still counts as positive. Empty when they give none or name both. An unsure positive still counts, so the member is told to call the vet. */
export const cleanResult = (v: string | null | undefined): CogginsResult => {
  const said = flat(v).replace(NON_REACTIVE, "negative"), t = said.replace(TURNED_ROUND, "");
  if (t === "-") return "negative";
  if (t === "+") return "positive";
  const negative = /\bneg\b|negativ[eoa]/.test(t);
  if (SAYS_POSITIVE.test(t)) return negative ? "" : "positive";
  // "Not positive, neg" names both, so it stays open too.
  return negative && !SAYS_POSITIVE.test(said) && !UNSURE.test(t) && !HOPED.test(t) ? "negative" : "";
};
