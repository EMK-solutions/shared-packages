"use client";

import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@emk/workflow-ui/lib/utils";

export interface FormMessageProps {
  tone: "error" | "success" | "info";
  /** Set it when the message stands in a live region already. */
  silent?: boolean;
  children: ReactNode;
}

const ICONS = { error: CircleAlert, success: CircleCheck, info: Info } as const;

function roleOf(tone: FormMessageProps["tone"]): "alert" | "status" {
  return tone === "error" ? "alert" : "status";
}

/** The result of an action. The text keeps the normal color: the dark `destructive` is too dark to read. */
export function FormMessage({ tone, silent = false, children }: FormMessageProps): React.JSX.Element {
  const isError = tone === "error";
  const Icon = ICONS[tone];
  return (
    <p
      role={silent ? undefined : roleOf(tone)}
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-sm text-foreground",
        isError
          ? "border-destructive/50 bg-destructive/10 dark:border-destructive dark:bg-destructive/25"
          : "border-border bg-muted",
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </p>
  );
}
