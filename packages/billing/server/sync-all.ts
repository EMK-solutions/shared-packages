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
 * Reads the state of every customer again, for the events that got lost. For one call a day. The customers with a running
 * subscription come first, because they pay: also those without an organization. Never throws.
 */
export async function syncAll(deps: PaymentDeps, options: { now: () => Date; endsAt: Date }): Promise<SyncAllResult> {
  const result: SyncAllResult = { synced: 0, failed: [], duplicates: [], strangers: [], isComplete: true };
  const isOver = (): boolean => options.now() >= options.endsAt;
  const seen = new Set<string>();

  /** False when the time is over. */
  async function sync(customerId: string): Promise<boolean> {
    if (seen.has(customerId)) return true;
    if (isOver()) return false;
    seen.add(customerId);
    const answer = await syncCustomer(deps, customerId, options.now());
    if (answer.kind === "failed") result.failed.push(customerId);
    // From the database, it is one that was deleted in this moment.
    if (answer.kind === "unknown_customer") result.strangers.push(customerId);
    if (answer.kind === "synced") {
      result.synced += 1;
      if (answer.hasDuplicates) result.duplicates.push(customerId);
    }
    return true;
  }

  try {
    for await (const customerId of deps.provider.runningCustomers()) {
      if (!(await sync(customerId))) return { ...result, isComplete: false };
    }
  } catch (error) {
    // The customers of the database are still worth a look.
    result.failed.push(providerErrorCode(error));
    result.isComplete = false;
  }

  for (let after: string | null = null; ; ) {
    const page = await listCustomers(deps.client, after, PAGE);
    if (page.kind === "failed") return { ...result, isComplete: false };
    for (const customerId of page.customerIds) {
      if (!(await sync(customerId))) return { ...result, isComplete: false };
    }
    if (page.customerIds.length < PAGE) return result;
    after = page.customerIds[page.customerIds.length - 1];
  }
}
