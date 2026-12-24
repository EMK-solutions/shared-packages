#!/usr/bin/env node
// Starts a Postgres in a container of its own, runs the database tests of every package, and stops the container.
// Docker chooses a free port of this computer, so the tests never meet a database that runs already.
// See AGENTS.md, "Database tests".
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const IMAGE = "postgres:17-alpine@sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67";
const LABEL = "emk-shared-packages-tests";
const PASSWORD = "postgres";
const READY_SECONDS = 60;
const SQL_FILES = ["roles.sql", "template.sql"];
const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 };

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");

class RunError extends Error {}

const interruption = new AbortController();
for (const signal of Object.keys(SIGNAL_EXIT_CODES)) {
  process.on(signal, () => interruption.abort(signal));
}

/** Runs docker and returns its exit code and output. */
function docker(args, { input = "", showErrors = false } = {}) {
  return new Promise((resolve, reject) => {
    // Detached, so that Ctrl+C in the terminal does not end docker before the id of the container is known.
    const child = spawn("docker", args, {
      detached: true,
      windowsHide: true,
      stdio: ["pipe", "pipe", showErrors ? "inherit" : "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (text) => (stdout += text));
    child.stderr?.setEncoding("utf8").on("data", (text) => (stderr += text));
    child.on("error", (error) =>
      reject(error.code === "ENOENT" ? new RunError("The database tests need Docker, and the command docker is missing.") : error),
    );
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    // A command that ends before it reads its input closes the pipe. Its exit code says what went wrong.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

async function startContainer() {
  const { code, stdout } = await docker(
    [
      "run", "--detach", "--rm", "--label", LABEL,
      "--tmpfs", "/var/lib/postgresql/data",
      "--env", `POSTGRES_PASSWORD=${PASSWORD}`,
      "--publish", "127.0.0.1::5432",
      IMAGE,
      // The packages test at the same time, and some tests open 20 connections. Postgres allows 100 by default.
      "-c", "max_connections=200",
    ],
    { showErrors: true },
  );
  const id = stdout.trim();
  if (code === 0) return id;
  // Docker prints the id also when it made the container and could not start it.
  if (id !== "") await docker(["rm", "--force", id]);
  throw new RunError("Docker did not start the container. Is Docker running?");
}

async function waitUntilReady(id) {
  const end = performance.now() + READY_SECONDS * 1000;
  while (performance.now() < end) {
    interruption.signal.throwIfAborted();
    // With -h, because the server also answers on its socket while it sets itself up.
    const { code } = await docker(["exec", id, "pg_isready", "-h", "127.0.0.1"]);
    if (code === 0) return;
    await sleep(200);
  }
  throw new RunError(`Postgres did not answer within ${READY_SECONDS} seconds.`);
}

async function readPort(id) {
  const { stdout, stderr } = await docker(["port", id, "5432/tcp"]);
  const port = /^127\.0\.0\.1:(\d+)$/m.exec(stdout)?.[1];
  if (port === undefined) throw new RunError(`Docker named no port of the container.\n${stdout}${stderr}`);
  return port;
}

async function runSqlFile(id, name) {
  const input = readFileSync(path.join(scriptDir, name), "utf8");
  const { code, stderr } = await docker(["exec", "-i", id, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], { input });
  if (code !== 0) throw new RunError(`${name} failed:\n${stderr}`);
}

/** Runs the tests and returns their exit code. An interruption ends the wait at once. */
function runTests(port) {
  const args = ["-r", "--if-present", "run", "test:db"];
  // On Windows, pnpm is a .cmd file, which needs a shell.
  const shell = process.platform === "win32";
  return new Promise((resolve, reject) => {
    const child = spawn(shell ? ["pnpm", ...args].join(" ") : "pnpm", shell ? [] : args, {
      cwd: repoRoot,
      shell,
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, EMK_TEST_DATABASE_URL: `postgresql://postgres:${PASSWORD}@127.0.0.1:${port}/postgres` },
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
    interruption.signal.addEventListener("abort", () => {
      child.kill(interruption.signal.reason);
      reject(interruption.signal.reason);
    });
  });
}

/** Stops only the container with this id. `--rm` deletes it then. */
async function stopContainer(id) {
  const { code, stderr } = await docker(["stop", id]);
  if (code !== 0) throw new RunError(`The container was not stopped. Stop it by hand: docker stop ${id}\n${stderr}`);
}

async function runAll() {
  const id = await startContainer();
  try {
    await waitUntilReady(id);
    const port = await readPort(id);
    for (const name of SQL_FILES) await runSqlFile(id, name);
    interruption.signal.throwIfAborted();
    return await runTests(port);
  } finally {
    await stopContainer(id);
  }
}

try {
  process.exitCode = await runAll();
} catch (error) {
  if (error !== interruption.signal.reason || error === undefined) {
    console.error(error instanceof RunError ? error.message : error);
  }
  process.exitCode = 1;
}
// Ends also when a program that the tests started still holds the output open.
if (interruption.signal.aborted) process.exit(SIGNAL_EXIT_CODES[interruption.signal.reason]);
