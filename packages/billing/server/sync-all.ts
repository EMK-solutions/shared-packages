import { listCustomers } from "./payment-calls";
import { providerErrorCode } from "./payment-provider";
import { syncCustomer, type PaymentDeps } from "./sync-customer";

const PAGE = 100;

export interface SyncAllResult {
  synced: number;
  /** The ids of customers for a log line. */
  failed: string[];
  /** They pay more than one subscription. */
  duplicates: string[];
  /** They have a subscription and no organization, for example after a deletion that did not reach the payment service. */
  strangers: string[];
  /** False when the time was over or a list could not be read. The next run starts from the beginning. */
  isComplete: boolean;
}

/**
 * Reads the state of every customer again, for the events that got lost. For one call a day.
 * Then looks for running subscriptions without an organization. Never throws.
 */
export async function syncAll(deps: PaymentDeps, options: { now: () => Date; endsAt: Date }): Promise<SyncAllResult> {
  const result: SyncAllResult = { synced: 0, failed: [], duplicates: [], strangers: [], isComplete: false };
  const isOver = (): boolean => options.now() >= options.endsAt;
  const known = new Set<string>();

  for (let after: string | null = null; ; ) {
    const page = await listCustomers(deps.client, after, PAGE);
    if (page.kind === "failed") return result;
    for (const customerId of page.customerIds) {
      if (isOver()) return result;
      known.add(customerId);
      const answer = await syncCustomer(deps, customerId, options.now());
      if (answer.kind === "failed") result.failed.push(customerId);
      if (answer.kind === "synced") {
        result.synced += 1;
        if (answer.hasDuplicates) result.duplicates.push(customerId);
      }
    }
    if (page.customerIds.length < PAGE) break;
    after = page.customerIds[page.customerIds.length - 1];
  }

  try {
    for await (const customerId of deps.provider.runningCustomers()) {
      if (isOver()) return result;
      if (known.has(customerId)) continue;
      known.add(customerId);
      // New since the lists were read, or without an organization.
      const answer = await syncCustomer(deps, customerId, options.now());
      if (answer.kind === "unknown_customer") result.strangers.push(customerId);
      if (answer.kind === "failed") result.failed.push(customerId);
    }
  } catch (error) {
    result.failed.push(providerErrorCode(error));
    return result;
  }
  result.isComplete = true;
  return result;
}
