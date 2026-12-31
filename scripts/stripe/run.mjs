#!/usr/bin/env node
// Starts stripe-mock, the fake server of Stripe, in a container of its own, runs the script `test:stripe` of every package
// that has one, and stops the container. Needs Docker and no Stripe account. See AGENTS.md, "Tests against stripe-mock".
import { spawnSync } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const IMAGE = "stripe/stripe-mock@sha256:ecaee43a151c7313ada1c02db1ef299da6b0d1cee8f0b9414a8ac1df980c5dbf";
const READY_SECONDS = 30;
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function docker(...args) {
  const result = spawnSync("docker", args, { encoding: "utf8", windowsHide: true });
  if (result.status !== 0) throw new Error(`docker ${args[0]} failed. Is Docker running?\n${result.stderr ?? result.error}`);
  return result.stdout.trim();
}

async function waitUntilReady(url) {
  for (let attempt = 0; attempt < READY_SECONDS * 5; attempt += 1) {
    // Any answer will do. Without a key it is 401.
    if (await fetch(url).then(() => true, () => false)) return;
    await sleep(200);
  }
  throw new Error(`stripe-mock did not answer within ${READY_SECONDS} seconds.`);
}

const id = docker("run", "--detach", "--rm", "--publish", "127.0.0.1::12111", IMAGE);
try {
  const port = /:(\d+)$/m.exec(docker("port", id, "12111/tcp"))[1];
  const url = `http://127.0.0.1:${port}`;
  await waitUntilReady(url);
  // On Windows, pnpm is a .cmd file, which needs a shell.
  const { status } = spawnSync("pnpm -r --if-present run test:stripe", {
    cwd: repoRoot,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, EMK_STRIPE_MOCK_URL: url },
  });
  process.exitCode = status ?? 1;
} finally {
  docker("stop", id);
}
