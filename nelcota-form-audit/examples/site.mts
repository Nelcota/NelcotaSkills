import { readFileSync } from "node:fs";
import { createServer } from "node:http";

export function createExampleServer() {
  const html = readFileSync(new URL("registration.html", import.meta.url));

  return createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    if (request.method === "GET" && pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
      return;
    }

    if (pathname === "/api/register") {
      response
        .writeHead(405, { "Content-Type": "text/plain; charset=utf-8" })
        .end("Run the form audit to supply mocked responses.");
      return;
    }

    response.writeHead(404).end();
  });
}

if (import.meta.main) {
  const port = Number(process.argv[2] ?? "4173");
  if (!Number.isSafeInteger(port) || port < 0 || port > 65_535) {
    throw new Error("Provide a port from 0 to 65535");
  }

  const server = createExampleServer();
  server.listen(port, "127.0.0.1", () => {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing example address");

    console.log(`http://127.0.0.1:${address.port}`);
  });
}
