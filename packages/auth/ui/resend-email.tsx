"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { FormMessage } from "./form-message";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthResult } from "../actions/auth-result";

/** Supabase refuses a second email to the same person within a minute, by default. */
const RESEND_WAIT_MS = 60_000;

export interface ResendEmailProps {
  /** Clock time of the last email, when this page sent one. */
  sentAt: number | null;
  onResend: () => Promise<AuthResult>;
  /** Called after each send, with its clock time. */
  onSent: (sentAt: number) => void;
  /** The text of the button, for example "Send a new code". */
  label: string;
  /** Says that the email went out. */
  sentText: string;
  /** While another action of the form runs, for example the log-in that this email serves. */
  disabled?: boolean;
}

function isTooEarly(sentAt: number | null): boolean {
  if (sentAt === null) {
    return false;
  }
  const elapsed = Date.now() - sentAt;
  // Negative when the clock of the device was set back. The server then decides.
  return elapsed >= 0 && elapsed < RESEND_WAIT_MS;
}

/** Sends an email again, only on a click. Within a minute of the last one, a click says why it must wait and sends nothing. */
export function ResendEmail(props: ResendEmailProps): React.JSX.Element {
  const { sentAt, onResend, onSent, label, sentText, disabled = false } = props;
  const t = useTranslations("auth");
  const { pending, error, submit } = useAuthSubmit();
  const [notice, setNotice] = useState<"sent" | "tooEarly" | null>(null);

  async function send(): Promise<AuthResult> {
    setNotice(null);
    const result = await onResend();
    if (result.ok) {
      setNotice("sent");
      onSent(Date.now());
    }
    return result;
  }

  function handleClick(): void {
    if (pending) {
      return;
    }
    if (isTooEarly(sentAt)) {
      setNotice("tooEarly");
    } else {
      void submit(send);
    }
  }

  return (
    <>
      {/* Here from the start, because a screen reader announces only changes of a region that it knows. */}
      <div role="status" className="empty:sr-only">
        {notice ? (
          <FormMessage tone={notice === "sent" ? "success" : "info"} silent>
            {notice === "sent" ? sentText : t("sent.resendTooEarly")}
          </FormMessage>
        ) : null}
      </div>
      {error ? <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage> : null}
      {/* Not disabled while it sends, so it keeps the focus. `useAuthSubmit` ignores a click while a send runs. */}
      <Button type="button" variant="outline" className="w-full" disabled={disabled} onClick={handleClick}>
        {label}
      </Button>
    </>
  );
}
