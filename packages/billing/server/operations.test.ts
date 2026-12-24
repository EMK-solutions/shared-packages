import { describe, expect, it } from "vitest";
import type { BillingClient } from "./billing-client";
import { releaseUsage, reserveUsage, settleUsage } from "./operations";
import { FAILURES, fakeClient } from "./testing/fake-client";

const REQUEST = {
  organizationId: "organization",
  operationKey: "key",
  workspaceId: "workspace",
  userId: "person",
  feature: "summary",
  credits: 40,
  validSeconds: 600,
};
const RESULT = { organizationId: "organization", operationKey: "key", credits: 13, costMicros: 12_300, details: { model: "small", tokens: 5 } };
const OPERATION = { organizationId: "organization", operationKey: "key" };
const GONE = { error: { code: "23503", message: "The workspace is gone." } };
const FAILED = { kind: "failed", code: null };

describe("reserveUsage", () => {
  it("calls reserve_usage", async () => {
    const client = fakeClient({ data: [{ is_reserved: true, credits_left: 60 }] });
    expect(await reserveUsage(client, REQUEST)).toEqual({ kind: "reserved", creditsLeft: 60 });
    expect(client.calls).toEqual([
      [
        "reserve_usage",
        {
          p_tenant_id: "organization",
          p_operation_key: "key",
          p_workspace_id: "workspace",
          p_user_id: "person",
          p_feature: "summary",
          p_credits: 40,
          p_valid_seconds: 600,
        },
      ],
    ]);
  });

  it("passes null for no workspace and no person", async () => {
    const client = fakeClient({ data: [{ is_reserved: true, credits_left: 60 }] });
    await reserveUsage(client, { ...REQUEST, workspaceId: null, userId: null });
    expect(client.calls[0][1]).toMatchObject({ p_workspace_id: null, p_user_id: null });
  });

  it("tells a refusal from a failure", async () => {
    const client = fakeClient({ data: [{ is_reserved: false, credits_left: 0 }] });
    expect(await reserveUsage(client, REQUEST)).toEqual({ kind: "refused", creditsLeft: 0 });
  });

  it.each(FAILURES)("fails after %s", async (_name, answer, code) => {
    expect(await reserveUsage(fakeClient(answer), REQUEST)).toEqual({ kind: "failed", code });
  });

  it.each(["23503", "23505"])("asks only once after %s", async (code) => {
    const client = fakeClient({ error: { code, message: "" } });
    expect(await reserveUsage(client, REQUEST)).toEqual({ kind: "failed", code });
    expect(client.calls).toHaveLength(1);
  });

  it.each<[string, unknown]>([
    ["nothing", null],
    ["an empty list", []],
    ["two rows", [{ is_reserved: true, credits_left: 1 }, { is_reserved: true, credits_left: 1 }]],
    ["a row that is not in a list", { is_reserved: true, credits_left: 1 }],
    ["a list without a row", [null]],
    ["a text for the answer", [{ is_reserved: "true", credits_left: 1 }]],
    ["a text for the credits", [{ is_reserved: true, credits_left: "1" }]],
    ["a part of a credit", [{ is_reserved: true, credits_left: 1.5 }]],
    ["a number that is not exact", [{ is_reserved: true, credits_left: 2 ** 53 }]],
    ["no credits", [{ is_reserved: true }]],
  ])("fails when the answer is %s", async (_name, data) => {
    expect(await reserveUsage(fakeClient({ data }), REQUEST)).toEqual(FAILED);
  });
});

describe("settleUsage", () => {
  it("calls settle_usage", async () => {
    const client = fakeClient({ data: 87 });
    expect(await settleUsage(client, RESULT)).toEqual({ kind: "settled", creditsLeft: 87 });
    expect(client.calls).toEqual([
      [
        "settle_usage",
        {
          p_tenant_id: "organization",
          p_operation_key: "key",
          p_credits: 13,
          p_cost_micros: 12_300,
          p_details: { model: "small", tokens: 5 },
        },
      ],
    ]);
  });

  it("names every parameter, also without a cost and details", async () => {
    const client = fakeClient({ data: 0 });
    expect(await settleUsage(client, { ...OPERATION, credits: 0, costMicros: null })).toEqual({ kind: "settled", creditsLeft: 0 });
    // A value that is undefined would be missing in the request, and the API would find no function.
    expect(client.calls[0][1]).toStrictEqual({
      p_tenant_id: "organization",
      p_operation_key: "key",
      p_credits: 0,
      p_cost_micros: null,
      p_details: {},
    });
  });

  it.each(FAILURES)("fails after %s, without a second call", async (_name, answer, code) => {
    const client = fakeClient(answer);
    expect(await settleUsage(client, RESULT)).toEqual({ kind: "failed", code });
    expect(client.calls).toHaveLength(1);
  });

  it.each<[string, unknown]>([
    ["nothing", null],
    ["an empty list", []],
    ["a text", "87"],
    ["a number that is not exact", 2 ** 53],
  ])("fails when the answer is %s", async (_name, data) => {
    expect(await settleUsage(fakeClient({ data }), RESULT)).toEqual(FAILED);
  });

  describe("when the workspace is deleted at the same moment", () => {
    it("repeats the same call once", async () => {
      const client = fakeClient(GONE, { data: 87 });
      expect(await settleUsage(client, RESULT)).toEqual({ kind: "settled", creditsLeft: 87 });
      expect(client.calls).toHaveLength(2);
      expect(client.calls[1]).toEqual(client.calls[0]);
    });

    it("gives the answer of the second call, and makes no third one", async () => {
      const client = fakeClient(GONE, GONE, { data: 87 });
      expect(await settleUsage(client, RESULT)).toEqual({ kind: "failed", code: "23503" });
      expect(client.calls).toHaveLength(2);
      expect(await settleUsage(fakeClient(GONE, new Error("Network")), RESULT)).toEqual(FAILED);
    });
  });
});

describe("releaseUsage", () => {
  it.each([null, undefined, ""])("calls release_usage, which answers %j", async (data) => {
    const client = fakeClient({ data });
    expect(await releaseUsage(client, OPERATION)).toEqual({ kind: "released" });
    expect(client.calls).toEqual([["release_usage", { p_tenant_id: "organization", p_operation_key: "key" }]]);
  });

  it.each(FAILURES)("fails after %s", async (_name, answer, code) => {
    expect(await releaseUsage(fakeClient(answer), OPERATION)).toEqual({ kind: "failed", code });
  });
});

it("does not throw when the client throws at once or answers nothing", async () => {
  const throwing: BillingClient = {
    rpc: () => {
      throw new Error("No client");
    },
  };
  const silent = { rpc: async () => undefined } as unknown as BillingClient;
  for (const client of [throwing, silent]) {
    expect(await reserveUsage(client, REQUEST)).toEqual(FAILED);
    expect(await settleUsage(client, RESULT)).toEqual(FAILED);
    expect(await releaseUsage(client, OPERATION)).toEqual(FAILED);
  }
});
