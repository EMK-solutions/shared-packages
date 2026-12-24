// The sign-in logic and the account roles in plain Node, in an app without @emk/ui-kit.
import assert from "node:assert/strict";
import { accountAccessFromRoles, canManageWorkspace } from "@emk/accounts/core/account-access";
import { WORKSPACE_ROLES } from "@emk/accounts/core/roles";
import { createAuthActions } from "@emk/auth/actions/create-auth-actions";
import { createAuthBrowserClient } from "@emk/auth/browser/create-auth-browser-client";
import { resolveSafeNext } from "@emk/auth/core/safe-next";
import { authMessagesFor } from "@emk/auth/messages";
import { createAuthServerClient } from "@emk/auth/server/create-auth-server-client";

for (const loaded of [createAuthActions, createAuthBrowserClient, createAuthServerClient]) {
  assert.equal(typeof loaded, "function");
}
assert.equal(authMessagesFor("fr").code.send, "Envoyer le code");

assert.equal(resolveSafeNext("/en/items?view=list", []), "/en/items?view=list");
assert.equal(resolveSafeNext("https://foreign.example/", ["https://app.example"]), null);

assert.deepEqual(WORKSPACE_ROLES, ["admin", "member", "guest"]);
assert.equal(canManageWorkspace(accountAccessFromRoles({ organizationRole: null, workspaceRole: "admin" })), true);

await assert.rejects(import("@emk/auth/ui/log-in-form"), (error) => {
  assert.equal(error.code, "ERR_MODULE_NOT_FOUND");
  assert.match(error.message, /@emk\/ui-kit/);
  return true;
});
