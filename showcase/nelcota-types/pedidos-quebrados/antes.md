**Como procurou:** leu os arquivos um por um. Não houve contagem antes nem depois, então não dá para saber se sobrou algo do mesmo tipo.

**Fora do pedido:** ligou três opções do modo estrito no `tsconfig.json` sem perguntar e escolheu sozinho os valores padrão das preferências.

```diff
src/api/http.ts
-export const getJson = async <T>(path: string): Promise<T> => {
+export const getJson = async (path: string): Promise<unknown> => {

src/orders/orders.api.ts
-export const listOrders = () => getJson<Order[]>('/orders?limit=50')
+export const listOrders = async (): Promise<OrderPage> => {
+  const path = '/orders?limit=50'
+  const parsed = parseOrderPage(await getJson(path))
+
+  if (!parsed.ok) throw new UnexpectedResponseError(path, parsed.reason)
+
+  return parsed.value
+}

tsconfig.json
     "strict": true,
+    "noUncheckedIndexedAccess": true,
+    "noImplicitReturns": true,
+    "noFallthroughCasesInSwitch": true,
```

**A resposta dele:**

> Corrigi a tela de pedidos. Achei mais quatro problemas do mesmo tipo no projeto e corrigi também. Os testes vão de 2 para 11 e `bunx tsc --noEmit` passa sem erro.
>
> **Por que quebrou:** a API (`GET /orders`) responde `{ data: [...], nextCursor }`, mas o código tratava a resposta como se fosse a lista de pedidos direto. O TypeScript não acusou porque `getJson<T>` devolvia o `any` do `response.json()` com o tipo `T` que a chamada pedisse.
>
> **Outros problemas do mesmo tipo:**
>
> 1. Status `refunded` sem rótulo: aparecia "refunded" em inglês. Troquei por um `Record<OrderStatus, string>` com "Reembolsado".
> 2. `order.items[0]!.name`: um pedido sem itens quebraria a tela. Agora mostra "—".
> 3. `readPreferences` com `JSON.parse(localStorage.getItem(KEY)!)`: agora o valor é conferido e, se não servir, usa um padrão. **Confira:** os valores padrão foram escolha minha (`pageSize: 50`, `showRefunded: true`).
> 4. `tsconfig.json`: liguei `noUncheckedIndexedAccess`, `noImplicitReturns` e `noFallthroughCasesInSwitch`.
