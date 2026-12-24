"use client";

import {
  createContext,
  useContext,
  useMemo,
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
  type Ref,
} from "react";

export interface AppPanelLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  ref?: Ref<HTMLAnchorElement>;
}

/** The link of the app's router. */
export type AppPanelLink = ComponentType<AppPanelLinkProps>;

/** The panel's own texts. Names of sections and destinations come with the profile. */
export interface AppPanelTexts {
  /** Name of the navigation landmark, for screen readers. */
  navigation: string;
  toggle: string;
  /** The button on the left edge that opens a hidden panel. */
  open: string;
  border: string;
  displayMenu: string;
  expanded: string;
  iconsOnly: string;
  hideOnItem: string;
  floatOverPage: string;
  edgeOpener: string;
  /** Name and description of the sheet on a narrow screen, for screen readers. */
  sheetTitle: string;
  sheetDescription: string;
}

export const DEFAULT_APP_PANEL_TEXTS: AppPanelTexts = {
  navigation: "Main navigation",
  toggle: "Toggle sidebar",
  open: "Open the panel",
  border: "Panel border",
  displayMenu: "Sidebar display",
  expanded: "Expanded",
  iconsOnly: "Icons only",
  hideOnItem: "Close on item click",
  floatOverPage: "Float over the page",
  edgeOpener: "Left-edge button",
  sheetTitle: "Sidebar",
  sheetDescription: "Displays the mobile sidebar.",
};

function PlainLink({ href, ref, ...props }: AppPanelLinkProps): React.JSX.Element {
  return <a ref={ref} href={href} {...props} />;
}

interface PanelHost {
  Link: AppPanelLink;
  texts: AppPanelTexts;
}

const PanelHostContext = createContext<PanelHost>({ Link: PlainLink, texts: DEFAULT_APP_PANEL_TEXTS });

/** What the app gives every part of the panel. */
export function PanelHostProvider({
  Link = PlainLink,
  texts,
  children,
}: {
  Link?: AppPanelLink;
  texts?: Partial<AppPanelTexts>;
  children: ReactNode;
}): React.JSX.Element {
  const host = useMemo<PanelHost>(() => ({ Link, texts: { ...DEFAULT_APP_PANEL_TEXTS, ...texts } }), [Link, texts]);
  return <PanelHostContext.Provider value={host}>{children}</PanelHostContext.Provider>;
}

export function usePanelHost(): PanelHost {
  return useContext(PanelHostContext);
}
