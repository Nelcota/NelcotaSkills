# Patterns de aplicação

## Sumário
1. Validação na fronteira (Standard Schema)
2. Configuração/env tipada
3. Erros: exceções vs. `Result`
4. Modelagem de domínio com unions e funções puras
5. Injeção de dependência sem framework
6. Async: cancelamento, timeout, concorrência
7. Resource management com `using`
8. Iteradores, geradores e streams
9. Datas com `Temporal`
10. Coleções: APIs nativas modernas
11. Organização de módulos
12. Classes: quando sim

---

## 1. Validação na fronteira

Todo dado que entra no sistema é `unknown` até ser validado. Defina o schema, derive o tipo.

```ts
import * as z from "zod"; // Zod 4; Valibot e ArkType seguem o mesmo padrão (Standard Schema)

export const CreateOrder = z.object({
  customerId: z.uuid(),
  items: z.array(z.object({ sku: z.string().min(1), qty: z.int().positive() })).min(1),
  coupon: z.string().optional(),
});
export type CreateOrder = z.infer<typeof CreateOrder>;

export async function handle(req: Request): Promise<Response> {
  const parsed = CreateOrder.safeParse(await req.json());
  if (!parsed.success) {
    return Response.json({ errors: z.flattenError(parsed.error) }, { status: 400 });
  }
  const order = await createOrder(parsed.data); // daqui pra dentro, tudo tipado
  return Response.json(order, { status: 201 });
}
```

Se o código for agnóstico de biblioteca (ex.: um framework seu), aceite `StandardSchemaV1` (`@standard-schema/spec`) em vez de acoplar a Zod.

## 2. Configuração/env tipada

Valide `process.env` uma vez na inicialização e exporte um objeto congelado. Falhe cedo.

```ts
// src/config.ts
import * as z from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.url(),
});

export const config = Object.freeze(Env.parse(process.env));
```

## 3. Erros: exceções vs. `Result`

- **Falha esperada do domínio** (saldo insuficiente, cupom expirado, validação): retorne um `Result`. Quem chama é obrigado a tratar.
- **Falha inesperada/infra** (banco caiu, bug): lance exceção com `cause` e deixe subir até um handler central.

```ts
export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export const ok = <T>(value: T) => ({ ok: true, value }) as const;
export const err = <E>(error: E) => ({ ok: false, error }) as const;

type ApplyCouponError =
  | { type: "not_found" }
  | { type: "expired"; expiredAt: Temporal.Instant }
  | { type: "min_total"; required: Cents };

function applyCoupon(cart: Cart, code: string): Result<Cart, ApplyCouponError> { /* … */ }

const r = applyCoupon(cart, code);
if (!r.ok) {
  switch (r.error.type) { /* exaustivo */ }
}
```

Para pipelines grandes de `Result`, `neverthrow` ou `Effect` são opções — mas não introduza `Effect` num projeto sem alinhar com o time; ele muda o estilo do código inteiro.

Classes de erro para exceções (campos declarados explicitamente — `constructor(readonly x)` é parameter property e não passa em `erasableSyntaxOnly`):

```ts
export class NotFoundError extends Error {
  override name = "NotFoundError";
  readonly resource: string;
  readonly id: string;
  constructor(resource: string, id: string, options?: ErrorOptions) {
    super(`${resource} ${id} não encontrado`, options);
    this.resource = resource;
    this.id = id;
  }
}
```

## 4. Modelagem de domínio

Dados como tipos imutáveis + funções puras de transição. Estado como union.

```ts
type Order =
  | { status: "draft"; id: OrderId; items: readonly Item[] }
  | { status: "placed"; id: OrderId; items: readonly Item[]; placedAt: Temporal.Instant }
  | { status: "cancelled"; id: OrderId; reason: string };

function place(order: Extract<Order, { status: "draft" }>, now: Temporal.Instant): Order {
  if (order.items.length === 0) throw new Error("Pedido vazio");
  return { ...order, status: "placed", placedAt: now };
}
```

A assinatura já impede `place` de receber um pedido cancelado — sem `if` em runtime.

## 5. Injeção de dependência sem framework

Dependências como parâmetros. Sem container, sem decorators, sem `reflect-metadata`.

```ts
// portas: tipos descrevendo o que o caso de uso precisa
type Deps = {
  orders: { save(o: Order): Promise<void>; byId(id: OrderId): Promise<Order | undefined> };
  clock: { now(): Temporal.Instant };
  events: { publish(e: DomainEvent): Promise<void> };
};

export const makePlaceOrder = ({ orders, clock, events }: Deps) =>
  async (id: OrderId) => {
    const order = await orders.byId(id);
    if (!order) throw new NotFoundError("Order", id);
    if (order.status !== "draft") return err({ type: "not_draft", status: order.status } as const);
    const placed = place(order, clock.now());
    await orders.save(placed);
    await events.publish({ type: "order:placed", orderId: id });
    return ok(placed);
  };

// composition root (main.ts): o único lugar que conhece implementações concretas
const placeOrder = makePlaceOrder({ orders: pgOrders(db), clock: systemClock, events: bus });
```

Repare na divisão da seção 3: pedido inexistente é exceção (o chamador passou um ID que não existe); pedido em outro estado é falha de domínio esperada → `Result`. Testes passam fakes simples — sem mocks mágicos.

## 6. Async

```ts
// timeout + cancelamento combinados
async function fetchJson(url: string, { signal }: { signal?: AbortSignal } = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.any([AbortSignal.timeout(5_000), ...(signal ? [signal] : [])]),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return (await res.json()) as unknown; // valide em seguida
}

// paralelo com tolerância a falhas
const results = await Promise.allSettled(urls.map((u) => fetchJson(u)));

// promise "deferred" sem gambiarra
const { promise, resolve, reject } = Promise.withResolvers<string>();

// normalizar função sync/async que pode lançar
const value = await Promise.try(() => maybeSyncOrAsync());

// consumir async iterable em array
const rows = await Array.fromAsync(db.stream("select * from t"));
```

Regras:
- Toda função async que faz I/O aceita `signal?: AbortSignal` e o repassa.
- Sem `forEach` com `async` — use `for…of` com `await` (sequencial) ou `Promise.all` (paralelo).
- Limite concorrência para N grande (`p-limit` ou um pool simples); `Promise.all` em 10 mil itens derruba serviços.
- Nunca deixe promise solta; se for intencional, `void task().catch(log)`.

## 7. Resource management com `using`

Substitui `try/finally` para liberar recursos. Tipado em `lib: es2026` (inclui `DisposableStack`/`AsyncDisposableStack`); roda no Node 24+/navegador atual.

```ts
function openTempDir(): AsyncDisposable & { path: string } {
  const path = mkdtempSync(join(tmpdir(), "job-"));
  return { path, [Symbol.asyncDispose]: () => rm(path, { recursive: true, force: true }) };
}

async function runJob() {
  await using dir = openTempDir();        // removido ao sair do escopo, mesmo com erro
  await using tx = await db.transaction(); // se o client suportar AsyncDisposable
  using span = tracer.startSpan("job");
  // …
}

// agregando vários recursos dinâmicos
await using stack = new AsyncDisposableStack();
const a = stack.use(await connectA());
stack.defer(() => console.log("limpo"));
```

## 8. Iteradores e geradores

Iterator helpers (ES2025) são preguiçosos e evitam arrays intermediários.

```ts
function* naturals() { let n = 0; while (true) yield n++; }

const firstEvenSquares = naturals()
  .filter((n) => n % 2 === 0)
  .map((n) => n * n)
  .take(5)
  .toArray(); // [0, 4, 16, 36, 64]

// paginação como async generator
async function* paginate<T>(fetchPage: (cursor?: string) => Promise<{ items: T[]; next?: string }>) {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    yield* page.items;
    cursor = page.next;
  } while (cursor);
}

for await (const user of paginate(api.listUsers)) { /* … */ }
```

## 9. Datas com `Temporal`

`Temporal` é global no Node 26 e nos navegadores atuais (tipos via `lib: esnext`); em ambientes sem suporte, use `temporal-polyfill`.

```ts
const now = Temporal.Now.instant();                        // momento absoluto (logs, timestamps)
const today = Temporal.Now.plainDateISO("America/Sao_Paulo"); // data de calendário
const due = today.add({ days: 30 });
const meeting = Temporal.ZonedDateTime.from("2026-12-10T14:00[America/Sao_Paulo]");
const diff = due.since(today).days;

// serialização: strings ISO; parse na fronteira com o schema
const Schema = z.object({ dueDate: z.iso.date().transform((s) => Temporal.PlainDate.from(s)) });
```

Escolha o tipo certo: `Instant` (momento), `ZonedDateTime` (momento + fuso), `PlainDate`/`PlainTime`/`PlainDateTime` (calendário sem fuso), `Duration`. Não use `Date` para aritmética de calendário; não use `moment`; `date-fns`/`dayjs` só em código legado.

## 10. Coleções nativas

```ts
Object.groupBy(orders, (o) => o.status);      // Partial<Record<status, Order[]>> — grupos podem faltar
Map.groupBy(orders, (o) => o.customerId);
items.toSorted((a, b) => a.price - b.price);  // não muta
items.with(0, replacement);
items.findLast((i) => i.active);
new Set(a).union(new Set(b));                 // intersection, difference, isSubsetOf…
structuredClone(deep);                        // não JSON.parse(JSON.stringify())
crypto.randomUUID();
Uint8Array.fromBase64(b64); bytes.toBase64(); // sem Buffer no código universal
RegExp.escape(userInput);
Math.sumPrecise(values);                      // soma sem erro de ponto flutuante acumulado

// ES2026 (lib es2026, TS 7.1+)
cache.getOrInsertComputed(key, (k) => expensive(k)); // Map/WeakMap — fim do "if (!has) set"
counts.getOrInsert(word, 0);
Iterator.concat(listA, listB, genC()).filter(isActive).toArray();
bytes.toHex(); Uint8Array.fromHex(hex);
JSON.parse(text, (key, value, { source }) => (key === "id" && source ? BigInt(source) : value)); // sem perder precisão; source só existe em primitivos
JSON.rawJSON("12345678901234567890");         // serializar número grande sem aspas
```

Propostas já tipadas em `lib: ["esnext"]` (use só se o runtime-alvo suportar ou houver polyfill):

```ts
const { user, orders } = await Promise.allKeyed({ user: getUser(id), orders: getOrders(id) });
for (const [a, b] of Iterator.zip([xs, ys])) { /* … */ }
for (const batch of rows.values().chunks(500)) await insertBatch(batch);
```

Antes de adicionar `lodash`, verifique se existe nativo. Para o que sobra, `es-toolkit` ou `remeda` (tipados e tree-shakeable).

## 11. Organização de módulos

- Organize por **feature/domínio** (`src/orders/`, `src/billing/`), não por tipo técnico (`controllers/`, `services/`, `models/`).
- Exports nomeados; evite `export default` (pior para refactor e auto-import).
- Evite barrels (`index.ts` reexportando tudo) dentro da aplicação: pioram tempo de build, tree-shaking e criam ciclos. Use-os só no ponto de entrada público de uma biblioteca.
- Aliases via `"imports"` do `package.json` (`#/orders/place.ts`).
- Um módulo = uma responsabilidade; arquivos pequenos e coesos.
- Tipos ao lado do código que os usa; `types.ts` global só para o que é realmente compartilhado.

### Import attributes para assets (TS 7.1+)

Declare tipos pelo **atributo**, não pela extensão. Assim o TS acusa import sem `with` e o tipo segue o que o runtime realmente entrega. Coloque num `.d.ts` global do projeto (bibliotecas não devem publicar isso).

```ts
// src/assets.d.ts
declare module "*" with { type: "css" } { const sheet: CSSStyleSheet; export default sheet; }
declare module "*" with { type: "text" } { const text: string; export default text; }
declare module "*" with { type: "bytes" } { const bytes: Uint8Array; export default bytes; }
```

```ts
import theme from "./theme.css" with { type: "css" };
import readme from "../README.md" with { type: "text" };
document.adoptedStyleSheets.push(theme);
```

`import source` (TS 7.1, `module` esnext/nodenext/preserve) carrega um módulo WebAssembly compilado sem instanciar — substitui `fetch` + `WebAssembly.compileStreaming` manual:

```ts
import source Engine from "./engine.wasm";
const instance = await WebAssembly.instantiate(Engine, imports);
```

## 12. Classes: quando sim

Use classe quando houver **estado mutável encapsulado com identidade e ciclo de vida** (client de conexão, cache, pool) ou quando uma API exigir (`extends Error`, Web Components).

- Campos privados de verdade com `#campo` (privacidade em runtime), não só `private`.
- `override` explícito (`noImplicitOverride`).
- Sem parameter properties (não são apagáveis).
- `static` blocks para inicialização complexa.
- Decorators: apenas o padrão TC39.
