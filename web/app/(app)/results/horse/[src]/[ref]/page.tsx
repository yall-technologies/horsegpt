import { HorseResultsPage, horseResultsMetadata } from "@features/results-standings/server";

export async function generateMetadata(props: Parameters<typeof horseResultsMetadata>[0]) {
  return horseResultsMetadata(props);
}
export default HorseResultsPage;
