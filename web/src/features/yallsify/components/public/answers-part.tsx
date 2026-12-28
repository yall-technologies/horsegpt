import type { PublicAnswer } from "../../domain/public-site";
import { Section } from "./section";

export const AnswersPart = ({ answers }: { answers: PublicAnswer[] | null }) => !answers?.length ? null : (
  <Section id="answers" title="Questions and answers">
    <ul className="grid gap-4">
      {answers.map((a, i) => <li key={i} className="grid gap-1"><h3 className="long-text">{a.question}</h3><p className="whitespace-pre-wrap long-text">{a.answer}</p></li>)}
    </ul>
  </Section>
);
