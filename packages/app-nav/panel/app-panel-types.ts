import type { ComponentType, ReactNode, SVGProps } from "react";
import type { DestinationMatch } from "./app-panel-matching";

export type AppPanelIcon = ComponentType<SVGProps<SVGSVGElement>>;

export interface AppPanelNamedAction {
  id: string;
  label: string;
  invoke: () => void;
}

/** An action that is only an icon. Its label is the tooltip and the accessible name. */
export interface AppPanelIconAction extends AppPanelNamedAction {
  icon: AppPanelIcon;
}

export interface AppPanelSectionActions {
  create?: AppPanelNamedAction;
  search?: AppPanelNamedAction;
  browse?: AppPanelNamedAction;
  manage?: AppPanelNamedAction;
}

export interface AppPanelChildList {
  available: readonly AppPanelDestination[];
  visible: readonly AppPanelDestination[];
  browseAction: AppPanelNamedAction;
  retryAction?: AppPanelNamedAction;
  loading?: boolean;
  error?: string;
  loadingLabel: string;
  emptyLabel: string;
  noMatchesLabel: string;
  searchLabel: string;
  clearSearchLabel: string;
}

/** The app's own content below a destination, such as a tree. */
export interface AppPanelContent {
  /** Not rendered while it is folded, so its own React state is lost then. */
  body: ReactNode;
  /** Used when nothing is stored. Folded when omitted. */
  defaultExpanded?: boolean;
  /** Goes before the label of the destination, in the name of the toggle. "Expand" when omitted. */
  expandLabel?: string;
  /** "Collapse" when omitted. */
  collapseLabel?: string;
}

export interface AppPanelDestination {
  id: string;
  label: string;
  href: string;
  icon?: AppPanelIcon;
  match?: DestinationMatch;
  disabled?: boolean;
  disabledLabel?: string;
  children?: AppPanelChildList;
  trailingAction?: AppPanelIconAction;
  /** Shown below the destination, and below its `children`. Not for a row of a child list. */
  content?: AppPanelContent;
}

export interface AppPanelSection {
  id: string;
  label: string;
  destinations: readonly AppPanelDestination[];
  defaultExpanded?: boolean;
  actions?: AppPanelSectionActions;
  expandLabel?: string;
  collapseLabel?: string;
}

/** Which sections, and which content below a destination, are open. The app decides where that is stored, and for whom. */
export interface AppPanelSectionState {
  readExpanded: (profileId: string, sectionId: string) => boolean | undefined;
  writeExpanded: (profileId: string, sectionId: string, expanded: boolean) => void;
  readContentExpanded?: (profileId: string, destinationId: string) => boolean | undefined;
  writeContentExpanded?: (profileId: string, destinationId: string, expanded: boolean) => void;
}

/** The name of the app at the top of the panel. */
export interface AppPanelBrand {
  label: string;
  href: string;
  /** Tooltip of the link. */
  title?: string;
  /** The address is a page of this app, so the click goes through `Link`. A plain anchor when omitted. */
  inApp?: boolean;
}

export interface AppPanelProfileOption {
  profileId: string;
  label: string;
  selectAction: AppPanelNamedAction;
}

export interface AppPanelProfileSelector {
  label: string;
  options: readonly AppPanelProfileOption[];
}

export interface AppPanelProfile {
  id: string;
  label: string;
  sections: readonly AppPanelSection[];
  selector?: AppPanelProfileSelector;
}
