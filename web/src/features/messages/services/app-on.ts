import "server-only";
import { switchOn } from "./switch-on";

// The app's on/off switch (feature_switches.messages_app_on).
export const appOn = () => switchOn("messages_app_on");
