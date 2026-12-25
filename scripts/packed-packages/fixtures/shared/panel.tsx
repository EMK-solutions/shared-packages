"use client";

import { AppShell, PageHeaderActions, type AppPanelLink, type AppPanelProfile, type SidebarPreferences } from "@emk/app-nav";
import { Button } from "@emk/ui-kit/ui/button";

function DotIcon(props: React.SVGProps<SVGSVGElement>): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

const nothing = (): void => undefined;

const website = {
  id: "website",
  label: "Website",
  href: "/projects/website",
  icon: DotIcon,
  trailingAction: { id: "pin", label: "Pin Website", icon: DotIcon, invoke: nothing },
};

const profile: AppPanelProfile = {
  id: "main",
  label: "Example app",
  selector: {
    label: "Product",
    options: [{ profileId: "main", label: "Main product", selectAction: { id: "main", label: "Open", invoke: nothing } }],
  },
  sections: [
    {
      id: "work",
      label: "Work",
      defaultExpanded: true,
      actions: { search: { id: "search", label: "Search projects", invoke: nothing } },
      destinations: [
        { id: "home", label: "Start page", href: "/", icon: DotIcon, match: "exact" },
        {
          id: "library",
          label: "Library",
          href: "/library",
          icon: DotIcon,
          trailingAction: { id: "add", label: "Add a shelf", icon: DotIcon, invoke: nothing },
          content: { defaultExpanded: true, body: <p>Shelf list</p> },
        },
        { id: "later", label: "Reports", href: "/reports", icon: DotIcon, disabled: true },
        {
          id: "projects",
          label: "Projects",
          href: "/projects",
          icon: DotIcon,
          children: {
            available: [website],
            visible: [website],
            browseAction: { id: "browse", label: "Browse all", invoke: nothing },
            loadingLabel: "Loading",
            emptyLabel: "No projects",
            noMatchesLabel: "No match",
            searchLabel: "Search projects",
            clearSearchLabel: "Clear",
          },
        },
      ],
    },
  ],
};

export interface PanelProps {
  preferences: SidebarPreferences;
  activePath: string;
  Link?: AppPanelLink;
  children: React.ReactNode;
}

export function Panel({ preferences, activePath, Link, children }: PanelProps): React.JSX.Element {
  return (
    <AppShell
      storagePrefix="packed"
      initialPreferences={preferences}
      panelWidth="20rem"
      Link={Link}
      profile={profile}
      activePath={activePath}
      sidebarFooter={<Button variant="ghost">Account</Button>}
    >
      <PageHeaderActions>
        <Button size="sm">New project</Button>
      </PageHeaderActions>
      {children}
    </AppShell>
  );
}
