import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";

interface Task {
  id: string;
  title: string;
  done: boolean;
}

const sampleTasks: readonly Task[] = [
  { id: "1", title: "Renew passport", done: false },
  { id: "2", title: "Book dentist", done: true },
  { id: "3", title: "Pay electricity bill", done: false },
  { id: "4", title: "Return library books", done: false },
];

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

/** Each server keeps its own copy of the sample tasks. */
export function createExampleServer() {
  const html = readFileSync(new URL("tasks.html", import.meta.url));
  const tasks = new Map(sampleTasks.map((task) => [task.id, { ...task }]));
  /** The last save applied to each task, read from the page's `Write-Order` header. */
  const lastSaves = new Map<string, { page: string; sequence: number }>();

  return createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const json = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/tasks") {
      response.writeHead(200, json).end(JSON.stringify([...tasks.values()]));
      return;
    }

    const id = /^\/api\/tasks\/([^/]+)$/.exec(url.pathname)?.[1];
    const task = id === undefined ? undefined : tasks.get(id);
    if (id !== undefined && !task) {
      response.writeHead(404).end();
      return;
    }

    if (task && request.method === "PATCH") {
      const body = await readJson(request);
      const done =
        typeof body === "object" && body !== null && "done" in body ? body.done : undefined;
      if (typeof done !== "boolean") {
        response.writeHead(400).end();
        return;
      }

      const [, page, sequence] =
        /^(\S+) (\d+)$/.exec(String(request.headers["write-order"] ?? "")) ?? [];
      if (page !== undefined && sequence !== undefined) {
        const last = lastSaves.get(task.id);
        // A save that arrives after a newer one from the same page must not undo it.
        if (last?.page === page && Number(sequence) <= last.sequence) {
          response.writeHead(200, json).end(JSON.stringify(task));
          return;
        }
        lastSaves.set(task.id, { page, sequence: Number(sequence) });
      }

      task.done = done;
      response.writeHead(200, json).end(JSON.stringify(task));
      return;
    }

    if (task && request.method === "DELETE") {
      tasks.delete(task.id);
      response.writeHead(204).end();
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
