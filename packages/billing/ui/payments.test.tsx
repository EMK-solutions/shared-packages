// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SubscriptionSummary } from "../core/subscription-state";
import { PlanCards, type PlanOffer } from "./plan-cards";
import { SubscriptionPanel } from "./subscription-panel";
import { NOW, renderUsage } from "./testing/render-usage";

afterEach(cleanup);
const PLANS: PlanOffer[] = [
  { key: "small", name: "Small", amount: 900, currency: "usd", credits: 40_000 },
  { key: "plain", name: "Plain", amount: 450, currency: "usd", credits: 0 },
];
const subscription: SubscriptionSummary = {
  planKey: "small", status: "active", isActive: true, periodEndsAt: "2027-02-10T00:00:00+00:00", endsAt: null,
};

describe("PlanCards", () => {
  it("shows the price and the credits, and says which plan was chosen", () => {
    const onChoose = vi.fn();
    renderUsage(<PlanCards plans={PLANS} onChoose={onChoose} />);
    expect(screen.getByText("$9 a month")).toBeTruthy();
    expect(screen.getByText("$4.50 a month")).toBeTruthy();
    expect(screen.getByText("40,000 credits a month, paid in advance")).toBeTruthy();
    expect(screen.getByText("No credits included")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Choose Plain" }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("plain");
  });

  it("knows a currency without cents", () => {
    renderUsage(<PlanCards plans={[{ ...PLANS[0], amount: 1200, currency: "jpy" }]} onChoose={null} />);
    expect(screen.getByText("¥1,200 a month")).toBeTruthy();
  });

  it("waits while the payment page opens, and has no buttons for a person who may not pay", () => {
    const { unmount } = renderUsage(<PlanCards plans={PLANS} onChoose={vi.fn()} isBusy />);
    expect(screen.getAllByRole<HTMLButtonElement>("button").every(({ disabled }) => disabled)).toBe(true);
    unmount();
    renderUsage(<PlanCards plans={PLANS} onChoose={null} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("SubscriptionPanel", () => {
  it.each<[Partial<SubscriptionSummary>, string]>([
    [{}, "Renews on February 10."],
    [{ endsAt: "2027-02-10T00:00:00+00:00" }, "Ends on February 10. It does not renew."],
    [{ status: "past_due" }, "The last payment failed. Check your card. New credits come after the payment."],
    [{ status: "unpaid", isActive: false }, "The plan is stopped, because a payment is missing."],
    [{ status: "canceled", isActive: false }, "This plan has ended."],
    [{ status: "incomplete", isActive: false }, "The first payment is not complete yet."],
  ])("says what happens next: %o", (values, text) => {
    renderUsage(<SubscriptionPanel subscription={{ ...subscription, ...values }} planName="Small" now={NOW} onManage={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it("opens the page of the payment service, for managers only", () => {
    const onManage = vi.fn();
    const { unmount } = renderUsage(<SubscriptionPanel subscription={subscription} planName="Small" now={NOW} onManage={onManage} />);
    fireEvent.click(screen.getByRole("button", { name: "Change plan, card or cancel" }));
    expect(onManage).toHaveBeenCalledOnce();
    unmount();
    renderUsage(<SubscriptionPanel subscription={subscription} planName="Small" now={NOW} onManage={null} />, "fr");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/Seul un propriétaire/)).toBeTruthy();
  });
});
