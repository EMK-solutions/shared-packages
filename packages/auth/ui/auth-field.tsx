"use client";

import type { ComponentProps } from "react";
import { Input } from "@emk/workflow-ui/ui/input";

export interface AuthFieldProps extends Omit<ComponentProps<typeof Input>, "id" | "name"> {
  id: string;
  label: string;
}

/**
 * A label and an input. The input has an id and no `name`: if the browser submits the form before the
 * page is ready, it then sends no email address or code.
 */
export function AuthField({ id, label, ...input }: AuthFieldProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input id={id} {...input} />
    </div>
  );
}
