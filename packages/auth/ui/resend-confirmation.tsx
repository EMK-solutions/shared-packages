"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { FormMessage } from "./form-message";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthResult } from "../actions/auth-result";

/** Sends the confirmation email again when a log-in fails because the address is not confirmed. */
export function ResendConfirmation({ onResend }: { onResend: () => Promise<AuthResult> }): React.JSX.Element {
  const t = useTranslations("auth");
  const [sent, setSent] = useState(false);
  const { pending, error, submit } = useAuthSubmit();
  const confirmation = useRef<HTMLDivElement>(null);

  // The button that had the focus is gone. A person who moved on to another field stays there.
  useEffect(() => {
    if (sent && (document.activeElement === null || document.activeElement === document.body)) {
      confirmation.current?.focus();
    }
  }, [sent]);

  async function resend(): Promise<AuthResult> {
    const result = await onResend();
    setSent(result.ok);
    return result;
  }

  return (
    <>
      {/* Here from the start, because a screen reader announces only changes of a region that it knows. */}
      <div ref={confirmation} role="status" tabIndex={-1} className="empty:sr-only focus:outline-none">
        {sent ? (
          <FormMessage tone="success" silent>
            {t("sent.resent")}
          </FormMessage>
        ) : null}
      </div>
      {error ? <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage> : null}
      {sent ? null : (
        <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => void submit(resend)}>
          {t("sent.resendConfirmation")}
        </Button>
      )}
    </>
  );
}
