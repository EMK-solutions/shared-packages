import type { BillingFailure } from "./billing-client";
import { providerErrorCode, type PaymentProvider } from "./payment-provider";

const ATTEMPTS = 3;

/**
 * After the organization is deleted: ends the customer and every subscription at the payment service, so that nobody pays
 * for something that is gone. Read the id with `findCustomer` before the deletion. Tries three times. After `failed`, log
 * the id of the customer: somebody has to delete it by hand. Never throws.
 */
export async function endCustomer(
  provider: Pick<PaymentProvider, "deleteCustomer">,
  customerId: string,
): Promise<{ kind: "ended" } | BillingFailure> {
  let code: string | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      await provider.deleteCustomer(customerId);
      return { kind: "ended" };
    } catch (error) {
      code = providerErrorCode(error);
    }
  }
  return { kind: "failed", code };
}
