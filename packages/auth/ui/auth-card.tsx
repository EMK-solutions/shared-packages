"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

export interface AuthCardProps {
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  /** Moves the focus to the title on mount, for a panel that replaces a form. */
  focusTitle?: boolean;
  children?: ReactNode;
}

/** The frame of every sign-in form: a bordered section named by its title. */
export function AuthCard({ title, description, footer, focusTitle = false, children }: AuthCardProps): React.JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) {
      titleRef.current?.focus();
    }
  }, [focusTitle]);

  return (
    <section
      aria-labelledby={titleId}
      className="flex w-full flex-col gap-5 rounded-lg border border-border bg-card p-6 text-card-foreground shadow-xs"
    >
      <header className="flex flex-col gap-1.5">
        <h1
          ref={titleRef}
          id={titleId}
          tabIndex={focusTitle ? -1 : undefined}
          aria-describedby={focusTitle && description ? descriptionId : undefined}
          className="text-xl font-semibold tracking-tight focus:outline-hidden"
        >
          {title}
        </h1>
        {description ? (
          <p id={descriptionId} className="wrap-break-word text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </header>
      {children}
      {footer ? <footer className="text-center text-sm text-muted-foreground">{footer}</footer> : null}
    </section>
  );
}
