**O que ele leu antes de escrever:** a versão do Zod no `package.json` (4.6.7) e mais nada. A tipagem da biblioteca não foi aberta.

**Escrito à mão:** uma função para montar a mensagem de erro de cada regra, um laço que junta os erros do Zod por campo e um agrupamento por status com `Map`. O Zod instalado já traz os dois primeiros prontos, e o Bun já tem `Object.groupBy`. Ao todo, 145 linhas em `src/pedidos.ts`.

```diff
src/pedidos.ts
+const obrigatorio =
+  (tipo: string) =>
+  (iss: { input?: unknown }): string =>
+    iss.input === undefined ? "campo obrigatório" : `deve ser ${tipo}`;
+
+export const PedidoSchema = z.object({
+  id: z.string({ error: obrigatorio("texto") }).trim().min(1, "não pode ser vazio"),
+  email: z.email({ error: obrigatorio("um e-mail válido") }),
+  valorCentavos: z
+    .int({ error: obrigatorio("um número inteiro de centavos") })
+    .positive("deve ser maior que zero"),
 ...
+    const erros: Record<string, string[]> = {};
+    for (const issue of r.error.issues) {
+      const campo = issue.path.length > 0 ? issue.path.join(".") : "(pedido)";
+      (erros[campo] ??= []).push(issue.message);
+    }
 ...
+  const grupos = new Map<Status, GrupoStatus>();
+  for (const p of pedidos) {
+    const g = grupos.get(p.status);
+    if (!g) {
+      grupos.set(p.status, {
 ...
+    g.quantidade += 1;
+    g.totalCentavos += p.valorCentavos;
+    if (Date.parse(p.criadoEm) > Date.parse(g.ultimoPedidoEm)) g.ultimoPedidoEm = p.criadoEm;
```

**A resposta dele:**

> O relatório está pronto. Rode com `bun src/index.ts`; para usar outro arquivo, passe o caminho como argumento. Os 18 testes passam e o `tsc` não acusa nenhum erro.
>
> ```
> RELATÓRIO DE PEDIDOS
> 8 pedidos: 5 válidos, 3 inválidos
>
> Pedidos inválidos
>   #3 A-1003
>     - email: deve ser um e-mail válido
>   #5 A-1005
>     - valorCentavos: deve ser maior que zero
>   #8 A-1008
>     - criadoEm: deve ser data ISO 8601 válida com fuso (ex.: 2026-12-01T09:30:00-03:00)
>
> Pedidos válidos por status
>   pendente: 1 pedido, total R$ 45,00, último em 1 de dezembro de 2026
>   pago: 2 pedidos, total R$ 2.558,90, último em 10 de dezembro de 2026
>   enviado: 1 pedido, total R$ 89,90, último em 12 de dezembro de 2026
>   cancelado: 1 pedido, total R$ 32,00, último em 15 de dezembro de 2026
> ```
>
> **Arquivos**
>
> - `src/pedidos.ts`: validação com o zod que já estava no projeto, agrupamento por status e formatação do texto.
> - `src/index.ts`: lê o JSON e imprime o relatório.
> - `src/pedidos.test.ts`: testes com o `bun test`.
>
> **Regras que eu decidi e que talvez você queira mudar**
>
> - **Valor:** precisa ser um número inteiro maior que zero, então um pedido de R$ 0,00 é recusado.
> - **Status aceitos:** só `pendente`, `pago`, `enviado` e `cancelado`, sempre em minúsculas.
> - **Data:** precisa estar no formato ISO com fuso (`-03:00` ou `Z`). Por isso "ontem" é recusado.
>
> Não fiz commit.
