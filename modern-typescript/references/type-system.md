# Sistema de tipos moderno

## Sumário
1. `satisfies` em vez de `as` e anotação que alarga
2. `as const` + union no lugar de `enum`
3. Discriminated unions e exaustividade
4. `const` type parameters
5. `NoInfer`
6. Type predicates inferidos e `asserts`
7. Branded types
8. Template literal types
9. Derive tipos, não duplique
10. `unknown`, narrowing e `Error.isError`
11. Tipos utilitários que valem a pena
12. O que evitar

---

## 1. `satisfies`

Valida que um valor obedece a um tipo **sem perder** o tipo literal inferido.

```ts
type Route = { path: `/${string}`; auth: boolean };

// ❌ anotação alarga: as chaves viram string e routes.qualquerCoisa compila
const routesWide: Record<string, Route> = { home: { path: "/", auth: false } };

// ✅ checa a forma e mantém as chaves e literais
const routes = {
  home: { path: "/", auth: false },
  admin: { path: "/admin", auth: true },
} as const satisfies Record<string, Route>;

type RouteName = keyof typeof routes; // "home" | "admin"
```

Use `as` apenas para casos realmente impossíveis de expressar (e comente). `as unknown as X` é sinal de modelagem errada.

## 2. Sem `enum`

`enum` gera código em runtime, não é apagável (quebra type stripping / `erasableSyntaxOnly`) e tem semântica estranha (enums numéricos aceitam qualquer número).

```ts
// ✅ objeto como fonte de verdade
export const OrderStatus = {
  Pending: "pending",
  Paid: "paid",
  Shipped: "shipped",
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
// "pending" | "paid" | "shipped"

// ✅ ou apenas a union, quando não precisa iterar nem nomear
type Theme = "light" | "dark" | "system";

// lista iterável derivada
const ALL_STATUSES = Object.values(OrderStatus);
```

## 3. Discriminated unions + exaustividade

Torne estados impossíveis irrepresentáveis.

```ts
// ❌ flags soltas: { loading: boolean; data?: User; error?: Error }
// ✅
type RemoteData<T, E = Error> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: E };

function render(state: RemoteData<User>): string {
  switch (state.status) {
    case "idle": return "—";
    case "loading": return "Carregando…";
    case "success": return state.data.name;
    case "error": return state.error.message;
    default: return assertNever(state);
  }
}

export function assertNever(x: never): never {
  throw new Error(`Caso não tratado: ${JSON.stringify(x)}`);
}
```

Ative também a regra `switch-exhaustiveness-check` do typescript-eslint.

## 4. `const` type parameters

Infere literais sem exigir `as const` de quem chama.

```ts
function defineRoles<const T extends readonly string[]>(roles: T): T {
  return roles;
}
const roles = defineRoles(["admin", "editor"]); // readonly ["admin", "editor"]
```

## 5. `NoInfer`

Impede que um parâmetro participe da inferência do genérico.

```ts
function createMachine<S extends string>(states: S[], initial: NoInfer<S>) {}

createMachine(["idle", "running"], "idle");    // ✅
createMachine(["idle", "running"], "stopped"); // ❌ erro, como deveria
```

## 6. Type predicates inferidos e `asserts`

Desde o TS 5.5, funções como `x => x !== undefined` são inferidas como predicados. Não escreva `is` à mão quando não for necessário.

```ts
const ids = [1, undefined, 3].filter((x) => x !== undefined); // number[]
```

Para validar e estreitar em sequência:

```ts
function assertDefined<T>(v: T, msg = "valor ausente"): asserts v is NonNullable<T> {
  if (v == null) throw new Error(msg);
}
```

## 7. Branded types

Evite trocar IDs/unidades de mesmo tipo primitivo.

```ts
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

type UserId = Brand<string, "UserId">;
type OrderId = Brand<string, "OrderId">;
type Cents = Brand<number, "Cents">;

// o brand é aplicado na fronteira, junto com a validação
const UserId = (raw: string): UserId => {
  if (!/^usr_[a-z0-9]{12}$/.test(raw)) throw new Error("UserId inválido");
  return raw as UserId; // único `as` aceitável: dentro do construtor do brand
};

function getOrder(id: OrderId) {}
getOrder(UserId("usr_abc123def456")); // ❌ erro de tipo
```

Libs de schema geram brands automaticamente (`z.string().brand<"UserId">()`, `v.brand()` no Valibot).

## 8. Template literal types

```ts
type EventName = `${"user" | "order"}:${"created" | "deleted"}`;
type CssVar = `--${string}`;
type Getter<K extends string> = `get${Capitalize<K>}`;
```

Útil para nomes de eventos, chaves de i18n, rotas tipadas.

## 9. Derive tipos, não duplique

Uma fonte de verdade; o resto é derivado.

```ts
const schema = z.object({ id: z.uuid(), email: z.email(), role: z.enum(["admin", "user"]) });
type User = z.infer<typeof schema>;

type UserPatch = Partial<Omit<User, "id">>;
type Role = User["role"];

const handlers = { create, update, remove } as const;
type Action = keyof typeof handlers;
type Result<A extends Action> = Awaited<ReturnType<(typeof handlers)[A]>>;
```

## 10. `unknown`, narrowing e erros

```ts
try {
  await save();
} catch (e) {                 // e: unknown (useUnknownInCatchVariables, ativo em strict)
  if (Error.isError(e)) {     // ES2026; funciona entre realms. Fallback: e instanceof Error
    logger.error(e.message, { cause: e.cause });
  }
  throw new Error("Falha ao salvar pedido", { cause: e });
}
```

Narrowing preferido: `in`, `typeof`, `instanceof`, discriminante, `Array.isArray`, predicados. TS 5.4+ preserva narrowing dentro de closures após a última atribuição, e TS 5.5+ estreita `obj[key]` quando `key` é constante.

## 11. Utilitários que valem a pena

- Nativos: `Partial`, `Required`, `Readonly`, `Pick`, `Omit`, `Record`, `Exclude`, `Extract`, `NonNullable`, `ReturnType`, `Parameters`, `Awaited`, `NoInfer`.
- Para tipos complexos, prefira `type-fest` a reinventar `DeepPartial`, `Simplify`, `SetRequired`, `Tagged`.
- `Simplify<T>` (`{ [K in keyof T]: T[K] } & {}`) para tornar intersecções legíveis no hover.

## 12. O que evitar

- `any` (inclusive implícito em `JSON.parse`, `res.json()`): trate como `unknown` e valide.
- `Function`, `Object`, `{}` como tipos. Use assinaturas concretas, `object`, `Record<string, unknown>` ou `unknown`.
- `!` non-null assertion para silenciar.
- Overloads quando uma union ou genérico resolve.
- Tipos "inteligentes" demais: se o hover vira um muro de condicionais, simplifique. Tipos são para pessoas lerem.
- `namespace` para organizar tipos — use módulos.
- `declare global` espalhado; centralize em um `env.d.ts`/`global.d.ts`.
