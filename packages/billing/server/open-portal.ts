import type { BillingFailure } from "./billing-client";
import { findCustomer } from "./payment-calls";
import { providerErrorCode } from "./payment-provider";
import type { PaymentDeps } from "./sync-customer";

/** The address of the page to change the plan and the card, to cancel, and with the invoices. Never throws. */
export async function openPortal(
  { client, provider }: Pick<PaymentDeps, "client" | "provider">,
  request: { organizationId: string; returnUrl: string; locale: string },
): Promise<{ kind: "ready"; url: string } | { kind: "no_customer" } | BillingFailure> {
  const found = await findCustomer(client, request.organizationId);
  if (found.kind === "failed") return found;
  const { customerId } = found;
  if (customerId === null) return { kind: "no_customer" };
  try {
    const { returnUrl, locale } = request;
    return { kind: "ready", url: await provider.createPortalSession({ customerId, returnUrl, locale }) };
  } catch (error) {
    return { kind: "failed", code: providerErrorCode(error) };
  }
}
