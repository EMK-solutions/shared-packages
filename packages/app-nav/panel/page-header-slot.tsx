"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const PageHeaderSlotContext = createContext<{
  target: HTMLElement | null;
  setTarget: (node: HTMLElement | null) => void;
  titleTarget: HTMLElement | null;
  setTitleTarget: (node: HTMLElement | null) => void;
  /** Whether a page puts its own title into the header. */
  hasTitle: boolean;
  /** Counts one page title in. Returns the function that counts it out. */
  registerTitle: () => () => void;
} | null>(null);

export function PageHeaderSlotProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [titleTarget, setTitleTarget] = useState<HTMLElement | null>(null);
  // A count, because the next page mounts in the same commit in which the last one leaves.
  const [titleCount, setTitleCount] = useState(0);
  const registerTitle = useCallback((): (() => void) => {
    setTitleCount((count) => count + 1);
    return () => setTitleCount((count) => count - 1);
  }, []);
  const hasTitle = titleCount > 0;
  const value = useMemo(
    () => ({ target, setTarget, titleTarget, setTitleTarget, hasTitle, registerTitle }),
    [target, titleTarget, hasTitle, registerTitle],
  );
  return <PageHeaderSlotContext.Provider value={value}>{children}</PageHeaderSlotContext.Provider>;
}

/** Where pages render their header actions. Placed once, inside the shell header. */
export function PageHeaderSlotTarget({ className }: { className?: string }): React.JSX.Element {
  const context = useContext(PageHeaderSlotContext);
  return <div ref={context?.setTarget} className={className} />;
}

/** Where the title of a page goes. Shows `children` while no page sets one. Placed once, inside the shell header. */
export function PageHeaderTitleTarget({ children }: { children: ReactNode }): React.JSX.Element {
  const context = useContext(PageHeaderSlotContext);
  return (
    // The whole width that the actions leave, so that a title can give its parts a share of it.
    <div className="flex min-w-0 flex-1 items-center">
      {context?.hasTitle ? null : children}
      <div ref={context?.setTitleTarget} className="flex min-w-0 flex-1 items-center gap-2 empty:hidden" />
    </div>
  );
}

/** Puts the title of a page into the shell header, in place of the default one. The page brings its own h1. */
export function PageHeaderTitle({ children }: { children: ReactNode }): React.JSX.Element | null {
  const context = useContext(PageHeaderSlotContext);
  const registerTitle = context?.registerTitle;
  // Before paint, so the default title is never painted beside this one.
  useLayoutEffect(() => registerTitle?.(), [registerTitle]);
  if (!context) {
    return <div className="flex w-full min-w-0 shrink-0 items-center gap-2 px-3 pt-2">{children}</div>;
  }
  return context.titleTarget ? createPortal(children, context.titleTarget) : null;
}

/** Renders page-specific controls (view switcher, actions) into the shell header. */
export function PageHeaderActions({ children }: { children: ReactNode }): React.JSX.Element | null {
  const context = useContext(PageHeaderSlotContext);
  if (!context) {
    return <div className="flex w-full shrink-0 items-center justify-end gap-2 px-3 py-1.5">{children}</div>;
  }
  return context.target ? createPortal(children, context.target) : null;
}
