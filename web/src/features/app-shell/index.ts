// App Shell: the frame every screen sits in (side menu, top bar, tab bar, public page frame, footer, offline
// and install helpers). Public door, safe to import anywhere, including screens that run on the phone.
// It composes the other apps, so it is an app, not core (core may never import an app).
export { AppShell } from "./components/app-shell";
export { PublicPage } from "./components/public-page";
export { InstallButton } from "./components/install-button";
export { OfflineBanner } from "./components/offline-banner";
export { DomTranslate } from "./components/dom-translate";
export { OfflineMember, ServiceWorkerRegister, forgetOfflinePages } from "./components/sw-register";
export { NAV, NAV_GROUPS, isActive, titleFor, type NavGroup, type NavItem } from "./config/nav";
export { AppsPicker } from "./components/apps-picker";
export { manifest } from "./manifest";
