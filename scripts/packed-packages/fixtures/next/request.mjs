// Prints the start page of the built app, requested with a cookie. The server lives only as long as this script.
import { createServer } from "node:http";

process.env.NODE_ENV = "production";
const { default: next } = await import("next");

const app = next({ dev: false, dir: import.meta.dirname });
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const response = await fetch(`http://127.0.0.1:${server.address().port}/`, { headers: { cookie: process.argv[2] } });
const html = await response.text();
process.stdout.write(html, () => process.exit(response.ok ? 0 : 1));
