"use client";

import type { SidebarPreferences } from "@emk/app-nav";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Panel } from "./panel";

export function AppFrame({ preferences, children }: { preferences: SidebarPreferences; children: React.ReactNode }): React.JSX.Element {
  return (
    <Panel preferences={preferences} activePath={usePathname()} Link={Link}>
      {children}
    </Panel>
  );
}
