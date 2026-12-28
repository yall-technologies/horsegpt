// App Shell: the frame every screen sits in (side menu, top bar, tab bar, apps dock sheet, swipe nav,
// public page frame, footer, offline and install helpers). Public door, safe to import anywhere.
// It composes the other apps, so it is an app, not core (core may never import an app).
export { AppShell } from "./components/app-shell";
export { AppsDockSheet } from "./components/apps-dock-sheet";
export { PublicPage } from "./components/public-page";
export { MemberNotFound } from "./components/member-not-found";
export { NotFoundWords } from "./components/not-found-words";
export { InstallButton } from "./components/install-button";
export { OfflineBanner } from "./components/offline-banner";
export { DomTranslate } from "./components/dom-translate";
export { OfflineMember, ServiceWorkerRegister, forgetOfflinePages } from "./components/sw-register";
export { PushToggle } from "./components/push-toggle";
export { PHONE_BANNER_SCRIPT } from "./config/phone-banner";
export { NAV, NAV_GROUPS, isActive, titleFor, type NavGroup, type NavItem } from "./config/nav";
export { useSwipeNav, SWIPE_ROUTES } from "./hooks/use-swipe-nav";
export { AppsPicker, type AppPickerRow } from "./components/apps-picker";
export { manifest } from "./manifest";
