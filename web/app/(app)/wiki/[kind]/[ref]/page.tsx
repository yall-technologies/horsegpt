import type { Metadata } from "next";
import { WikiSubjectPage, wikiSubjectMetadata } from "@features/chat-ai/server";

type Props = Parameters<typeof wikiSubjectMetadata>[0];
export function generateMetadata(props: Props): Promise<Metadata> {
  return wikiSubjectMetadata(props);
}
export default WikiSubjectPage;
