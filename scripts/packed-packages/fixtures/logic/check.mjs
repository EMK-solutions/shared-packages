// The sign-in logic, the account roles and the server functions of billing in plain Node, in an app without @emk/ui-kit.
import assert from "node:assert/strict";
import { accountAccessFromRoles, canManageWorkspace } from "@emk/accounts/core/account-access";
import { WORKSPACE_ROLES } from "@emk/accounts/core/roles";
import { createAuthActions } from "@emk/auth/actions/create-auth-actions";
import { createAuthBrowserClient } from "@emk/auth/browser/create-auth-browser-client";
import { resolveSafeNext } from "@emk/auth/core/safe-next";
import { authMessagesFor } from "@emk/auth/messages";
import { createAuthServerClient } from "@emk/auth/server/create-auth-server-client";
import { creditsForCost, microsFromUsd } from "@emk/billing/core/credits";
import { usageMessagesFor } from "@emk/billing/messages";
import { reserveUsage } from "@emk/billing/server/operations";
import { readUsageSummary } from "@emk/billing/server/read-summary";

for (const loaded of [createAuthActions, createAuthBrowserClient, createAuthServerClient]) {
  assert.equal(typeof loaded, "function");
}
assert.equal(authMessagesFor("fr").code.send, "Envoyer le code");

assert.equal(resolveSafeNext("/en/items?view=list", []), "/en/items?view=list");
assert.equal(resolveSafeNext("https://foreign.example/", ["https://app.example"]), null);

assert.deepEqual(WORKSPACE_ROLES, ["admin", "member", "guest"]);
assert.equal(canManageWorkspace(accountAccessFromRoles({ organizationRole: null, workspaceRole: "admin" })), true);

assert.equal(creditsForCost(microsFromUsd(0.0123), 1000), 13);
assert.equal(usageMessagesFor("fr").left, "Crédits restants");
const refusing = { rpc: async () => ({ data: [{ is_reserved: false, credits_left: 4 }], error: null }) };
const request = { organizationId: "a", operationKey: "b", workspaceId: null, userId: null, feature: "text", credits: 5, validSeconds: 60 };
assert.deepEqual(await reserveUsage(refusing, request), { kind: "refused", creditsLeft: 4 });
assert.deepEqual(await readUsageSummary({ rpc: async () => ({ data: [], error: null }) }, "a"), { kind: "ready", summary: null });

await assert.rejects(import("@emk/auth/ui/log-in-form"), (error) => {
  assert.equal(error.code, "ERR_MODULE_NOT_FOUND");
  assert.match(error.message, /@emk\/ui-kit/);
  return true;
});
