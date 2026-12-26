import type { Metadata } from "next";
import { CardPage, cardPreview } from "@features/my-horses/server";

type Props = { params: Promise<{ token: string }> };
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => cardPreview((await params).token);
export default CardPage;
