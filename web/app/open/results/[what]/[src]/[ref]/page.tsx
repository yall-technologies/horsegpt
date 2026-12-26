import type { Metadata } from "next";
import { SITE } from "@core/config/search-host";
import { OpenResultsPage } from "@features/results-standings/server";

type Props = { params: Promise<{ what: string; src: string; ref: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { what, src, ref } = await params;
  return { title: "Published results", openGraph: { title: "Published results", siteName: "HorseGPT", images: [`${SITE}/results/picture/${what}/${src}/${ref}`] } };
}
export default OpenResultsPage;
