"use client";

import type { FormEvent, ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { FormMessage } from "./form-message";
import type { AuthErrorKey } from "../core/auth-error";

/** Reads a field by its id. */
export type ReadField = (id: string) => string;

export interface AuthFormProps {
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  error: AuthErrorKey | null;
  onSubmit: (read: ReadField) => void;
  /** Shown below the error, for an action that repairs it. */
  errorAction?: ReactNode;
  children: ReactNode;
}

/** The fields, the error and the submit button. It reads the inputs on submit, so it also sees text filled in before the page was ready. */
export function AuthForm(props: AuthFormProps): React.JSX.Element {
  const { submitLabel, pendingLabel, pending, error, onSubmit, errorAction, children } = props;
  const t = useTranslations("auth.errors");

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const { elements } = event.currentTarget;
    onSubmit((id) => {
      const field = elements.namedItem(id);
      return field instanceof HTMLInputElement ? field.value : "";
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {children}
      {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
      {error ? errorAction : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
