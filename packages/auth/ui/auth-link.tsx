"use client";

import type { ReactNode } from "react";

/** A plain link, because the forms know no router. */
export function AuthLink({ href, children }: { href: string; children: ReactNode }): React.JSX.Element {
  return (
    <a
      href={href}
      className="rounded-sm text-sm text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      {children}
    </a>
  );
}
