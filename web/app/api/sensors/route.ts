import { sensorRoute } from "@features/ranchwatch/server";

// Barn sensors report here with their own key (checked in the database), never a member session.
export const dynamic = "force-dynamic";
export const POST = sensorRoute;
