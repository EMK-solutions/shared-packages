"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const PageHeaderSlotContext = createContext<{
  target: HTMLElement | null;
  setTarget: (node: HTMLElement | null) => void;
} | null>(null);

export function PageHeaderSlotProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  return (
    <PageHeaderSlotContext.Provider value={{ target, setTarget }}>
      {children}
    </PageHeaderSlotContext.Provider>
  );
}

/** Where pages render their header actions. Placed once, inside the shell header. */
export function PageHeaderSlotTarget({ className }: { className?: string }): React.JSX.Element {
  const context = useContext(PageHeaderSlotContext);
  return <div ref={context?.setTarget} className={className} />;
}

/** Renders page-specific controls (view switcher, actions) into the shell header. */
export function PageHeaderActions({ children }: { children: ReactNode }): React.JSX.Element | null {
  const context = useContext(PageHeaderSlotContext);
  if (!context) {
    return <div className="flex w-full shrink-0 justify-end px-3 py-1.5">{children}</div>;
  }
  return context.target ? createPortal(children, context.target) : null;
}
