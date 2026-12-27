type CaseStatus = "open" | "placed" | "closed";
/** Where a horse's file stands, from its stage: adopted is placed, staying for good or passed on is closed, the rest is open. */
export const statusFor = (stage: string): CaseStatus => (stage === "adopted" ? "placed" : stage === "sanctuary" || stage === "passed" ? "closed" : "open");
type Agreement = { answer: string | null; taken_back_at: string | null; case_id: string | null };
/** Where an agreement stands. One whose horse's file was deleted before an answer counts as taken back. */
export const agreementState = (a: Agreement): "yes" | "no" | "back" | "waiting" => (a.answer === "yes" || a.answer === "no" ? a.answer : a.taken_back_at || !a.case_id ? "back" : "waiting");
