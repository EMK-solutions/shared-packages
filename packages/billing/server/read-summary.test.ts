import { describe, expect, it } from "vitest";
import { readUsageSummary } from "./read-summary";
import { FAILURES, fakeClient } from "./testing/fake-client";

const ROW = {
  on_limit: "warn",
  monthly_credits: 120,
  used_credits: 130,
  used_prepaid_credits: 10,
  reserved_credits: 15,
  prepaid_credits_left: 40,
  credits_left: 25,
  resets_at: "2027-01-01T00:00:00+00:00",
  prepaid_expires_at: "2027-01-20T09:30:00.123456+00:00",
};

describe("readUsageSummary", () => {
  it("calls usage_summary", async () => {
    const client = fakeClient({ data: [ROW] });
    expect(await readUsageSummary(client, "organization")).toEqual({
      kind: "ready",
      summary: {
        onLimit: "warn",
        monthlyCredits: 120,
        usedCredits: 130,
        usedPrepaidCredits: 10,
        reservedCredits: 15,
        prepaidCreditsLeft: 40,
        creditsLeft: 25,
        resetsAt: "2027-01-01T00:00:00+00:00",
        prepaidExpiresAt: "2027-01-20T09:30:00.123456+00:00",
      },
    });
    expect(client.calls).toEqual([["usage_summary", { p_tenant_id: "organization" }]]);
  });

  it("has no end without prepaid credits that expire", async () => {
    const answer = await readUsageSummary(fakeClient({ data: [{ ...ROW, prepaid_expires_at: null }] }), "organization");
    expect(answer).toMatchObject({ kind: "ready", summary: { prepaidExpiresAt: null } });
  });

  it("has no summary for a person who is not a member", async () => {
    expect(await readUsageSummary(fakeClient({ data: [] }), "organization")).toEqual({ kind: "ready", summary: null });
  });

  it("drops a column that it does not know", async () => {
    const answer = await readUsageSummary(fakeClient({ data: [{ ...ROW, cost_micros: 5 }] }), "organization");
    expect(JSON.stringify(answer)).not.toContain("cost");
  });

  it.each(FAILURES)("fails after %s", async (_name, answer, code) => {
    expect(await readUsageSummary(fakeClient(answer), "organization")).toEqual({ kind: "failed", code });
  });

  it.each<[string, unknown]>([
    ["nothing", null],
    ["a row that is not in a list", ROW],
    ["two rows", [ROW, ROW]],
    ["an unknown limit", [{ ...ROW, on_limit: "block" }]],
    ...["monthly_credits", "used_credits", "used_prepaid_credits", "reserved_credits", "prepaid_credits_left", "credits_left"].flatMap(
      (column): [string, unknown][] => [
        [`a text in ${column}`, [{ ...ROW, [column]: "5" }]],
        [`a number that is not exact in ${column}`, [{ ...ROW, [column]: 2 ** 53 }]],
      ],
    ),
    ["no reset", [{ ...ROW, resets_at: null }]],
    ["a reset that is no time", [{ ...ROW, resets_at: "soon" }]],
    ["an end that is no time", [{ ...ROW, prepaid_expires_at: "infinity" }]],
    ["no column for the end", [{ ...ROW, prepaid_expires_at: undefined }]],
  ])("fails when the answer is %s", async (_name, data) => {
    expect(await readUsageSummary(fakeClient({ data }), "organization")).toEqual({ kind: "failed", code: null });
  });
});
