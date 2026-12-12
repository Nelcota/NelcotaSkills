import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const orders = [
  { id: "1024", customer: "Alex Lee", status: "Preparing", fulfillment: "Delivery" },
  { id: "1025", customer: "Sam Chen", status: "Shipped", fulfillment: "Pickup" },
  { id: "1026", customer: "Alex Lee", status: "Shipped", fulfillment: "Pickup" },
  { id: "1027", customer: "Alex Lee", status: "Shipped", fulfillment: "Delivery" },
];

export function createExampleServer() {
  const html = readFileSync(new URL("orders.html", import.meta.url));

  return createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/orders") {
      const search = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const status = url.searchParams.get("status") ?? "all";
      const pickupOnly = url.searchParams.get("pickup") === "yes";
      const matches = orders.filter(
        (order) =>
          `#${order.id} ${order.customer}`.toLowerCase().includes(search) &&
          (status === "all" || order.status.toLowerCase() === status) &&
          (!pickupOnly || order.fulfillment === "Pickup"),
      );

      response
        .writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify(matches));
      return;
    }

    response.writeHead(404).end();
  });
}

if (import.meta.main) {
  const portArgument = process.argv[2] ?? "4173";
  const port = Number(portArgument);
  if (!/^\d+$/.test(portArgument) || port > 65_535) {
    console.error("Provide a port from 0 to 65535");
    process.exit(1);
  }

  const server = createExampleServer();
  server.on("error", (error: NodeJS.ErrnoException) => {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${port} is in use. Pass another port, or 0 for a free one.`
        : `Could not start the example server: ${error.message}`,
    );
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing example address");

    console.log(`http://127.0.0.1:${address.port}`);
  });
}
