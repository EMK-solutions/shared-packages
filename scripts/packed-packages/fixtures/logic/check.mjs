// The sign-in logic in plain Node, in an app without @emk/ui-kit.
import assert from "node:assert/strict";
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

await assert.rejects(import("@emk/auth/ui/log-in-form"), (error) => {
  assert.equal(error.code, "ERR_MODULE_NOT_FOUND");
  assert.match(error.message, /@emk\/ui-kit/);
  return true;
});
