"use client";

import type { ComponentProps, ReactNode } from "react";
import { Input } from "@emk/workflow-ui/ui/input";

export interface AuthFieldProps extends Omit<ComponentProps<typeof Input>, "id" | "name"> {
  id: string;
  label: string;
  hint?: string;
  /** Shown next to the label. The Tab key reaches it after the input. */
  link?: ReactNode;
  /** A control inside the input, at its end. */
  endControl?: ReactNode;
}

/**
 * A label and an input. The input has an id and no `name`: if the browser submits the form before the
 * page is ready, it then sends no email address or password.
 */
export function AuthField({ id, label, hint, link, endControl, ...input }: AuthFieldProps): React.JSX.Element {
  const hintId = `${id}-hint`;
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative order-1 col-span-2">
        <Input id={id} aria-describedby={hint ? hintId : undefined} {...input} />
        {endControl}
      </div>
      {hint ? (
        <p id={hintId} className="order-1 col-span-2 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {link}
    </div>
  );
}
