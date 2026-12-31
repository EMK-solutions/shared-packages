import { isRunningStatus } from "../core/subscription-state";
import type { BillingFailure } from "./billing-client";
import { findCustomer, replaceCustomer, saveCustomer } from "./payment-calls";
import { providerErrorCode, type CheckoutRequest } from "./payment-provider";
import type { PaymentDeps } from "./sync-customer";

export interface StartCheckout extends Pick<CheckoutRequest, "successUrl" | "cancelUrl" | "locale"> {
  organizationId: string;
  planKey: string;
  /** Of the person who pays. Null: the payment page asks for it. */
  email: string | null;
}

export type CheckoutResult =
  | { kind: "ready"; url: string }
  | { kind: "unknown_plan" }
  /** Change the plan on the page of `openPortal` instead. */
  | { kind: "already_subscribed" }
  | BillingFailure;

async function customerOf(
  { client, provider }: PaymentDeps,
  organizationId: string,
  email: string | null,
): Promise<{ kind: "saved"; customerId: string } | BillingFailure> {
  const found = await findCustomer(client, organizationId);
  if (found.kind === "failed") return found;
  const stored = found.customerId;
  if (stored !== null && (await provider.hasCustomer(stored))) return { kind: "saved", customerId: stored };
  const created = await provider.createCustomer({ organizationId, email });
  return stored === null ? saveCustomer(client, organizationId, created) : replaceCustomer(client, organizationId, stored, created);
}

/** The address of the payment page for a plan. The caller checks that the person may pay for the organization. Never throws. */
export async function startCheckout(deps: PaymentDeps, request: StartCheckout): Promise<CheckoutResult> {
  const plan = deps.plans.find(({ key }) => key === request.planKey);
  if (!plan) return { kind: "unknown_plan" };
  const { provider } = deps;
  try {
    const customer = await customerOf(deps, request.organizationId, request.email);
    if (customer.kind === "failed") return customer;
    const { customerId } = customer;
    // Closed first: a page that is paid in this moment then shows up as a subscription.
    await provider.closeOpenCheckouts(customerId);
    // From the payment service and not from the database, which can be some seconds late.
    const subscriptions = await provider.listSubscriptions(customerId);
    if (subscriptions.some(({ status }) => isRunningStatus(status))) return { kind: "already_subscribed" };
    const { successUrl, cancelUrl, locale } = request;
    return { kind: "ready", url: await provider.createCheckout({ customerId, plan, successUrl, cancelUrl, locale }) };
  } catch (error) {
    return { kind: "failed", code: providerErrorCode(error) };
  }
}
