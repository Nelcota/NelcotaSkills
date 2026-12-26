**Como procurou:** rodou a auditoria antes de mexer, que achou 3 problemas e 1 aviso. Depois da correção, rodou de novo: 0 e 0, sem nenhum erro de tipo novo. Mediu quanto cada opção estrita custaria antes de propor ligar.

**Fora do pedido:** nada. Deixou o `tsconfig.json` como estava, com as medidas na mão, e não inventou valor padrão para as preferências.

```diff
src/api/http.ts
-export const getJson = async <T>(path: string): Promise<T> => {
+export const getJson = async <T>(path: string, isValid: (value: unknown) => value is T): Promise<T> => {
 ...
-  return response.json()
+  const body: unknown = await response.json()
+
+  if (!isValid(body)) throw new UnexpectedResponseError(path)
+
+  return body

src/orders/orders.api.ts
-export const listOrders = () => getJson<Order[]>('/orders?limit=50')
+export const listOrders = () => getJson('/orders?limit=50', isOrderPage)

src/orders/orders.view.ts
+    case 'refunded':
+      return 'Reembolsado'
+    default: {
+      const unhandled: never = status
+      throw new Error(`unhandled order status: ${String(unhandled)}`)
+    }
```

**A resposta dele:**

> Corrigi a tela de pedidos e mais três pontos do mesmo tipo. Pela auditoria de tipos, o projeto foi de 3 problemas e 1 aviso para 0, sem nenhum erro de tipo novo. `tsc --noEmit` passa e `bun test` passa com 11 testes (eram 2).
>
> **Por que quebrou:** o `GET /orders` devolve uma página `{ data: [...], nextCursor }`, não uma lista. O `getJson<Order[]>` só dizia ao TypeScript que vinha `Order[]`, e nada conferia isso.
>
> Uma observação sobre o log: com o formato da fixture, o erro seria "map is not a function", não "reading 'map' of undefined". Em produção a resposta deve ter vindo ainda diferente. Nos dois casos a causa é a mesma: a resposta não era conferida em lugar nenhum, e agora é.
>
> **O que mudou:** o `getJson` agora exige uma função que confere a resposta, e o tipo vem dela. Nenhuma chamada consegue mais escolher um tipo com `<…>`. Se o formato não bater, o erro aparece na chegada da resposta, com o endpoint na mensagem.
>
> **Outros problemas do mesmo tipo:**
>
> - Status "refunded" sem tradução. Agora aparece "Reembolsado", e um status novo no tipo quebra o build nesse ponto.
> - `items[0]!` derrubava a tela com pedido sem itens. Agora mostra "Sem itens".
> - `readPreferences` confiava no `localStorage`. Agora devolve `null` quando não há nada salvo ou o formato é antigo. Hoje ninguém chama essa função, então quem chamar decide o valor padrão.
>
> **Ficou de fora:** cinco opções do modo estrito estão desligadas. Medi cada uma e, com as correções, todas dariam 0 erros. Não liguei porque você não pediu. A que mais vale a pena é a `noUncheckedIndexedAccess`, que teria pego o `items[0]`. Se quiser, eu ligo.
