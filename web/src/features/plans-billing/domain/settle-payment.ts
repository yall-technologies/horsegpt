// One payment, once the database has accepted it: ask the partner, then record its answer.
// No answer is not a "no": the money may have moved, so the payment stays pending for staff instead of being marked failed.
type Answer = { paid: true; ref: string } | { paid: false; why: string };
export type Settled = "released" | "failed" | "pending";

export async function settlePayment(ask: () => Promise<Answer>, record: (a: Answer) => Promise<boolean>): Promise<Settled> {
  let answer: Answer;
  try {
    answer = await ask();
  } catch {
    return "pending";
  }
  if (!(await record(answer))) return "pending";
  return answer.paid ? "released" : "failed";
}
