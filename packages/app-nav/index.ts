// No "use client" here: a server component imports readSidebarPreferences from this file too.
// Each component brings its own.
export { AppShell, type AppShellProps } from "./panel/app-shell";
export { NavItem } from "./panel/nav-item";
export { NavSection } from "./panel/nav-section";
export { PageHeaderActions, PageHeaderTitle } from "./panel/page-header-slot";
export { ProfileSelector } from "./panel/profile-selector";
export { readSidebarPreferences } from "./panel/sidebar-cookies";
export { useAppPanelItemSelect } from "./panel/use-app-panel-item-select";
export { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./panel/sidebar-preferences";
export type { AppPanelLink, AppPanelLinkProps, AppPanelTexts } from "./panel/panel-host";
export type {
  AppPanelBrand,
  AppPanelContent,
  AppPanelDestination,
  AppPanelChildList,
  AppPanelIcon,
  AppPanelIconAction,
  AppPanelNamedAction,
  AppPanelProfile,
  AppPanelProfileOption,
  AppPanelProfileSelector,
  AppPanelSection,
  AppPanelSectionActions,
  AppPanelSectionState,
} from "./panel/app-panel-types";
