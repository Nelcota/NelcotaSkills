**O que ele leu antes de escrever:** as versões no `bun.lock` e a tipagem do Zod 4.6.7 em `node_modules`: as funções de validação, as opções de data com fuso e a pasta de idiomas, onde achou o português.

**Usado do que já estava instalado:** `z.flattenError` para juntar os erros por campo, as mensagens em português que já vêm no Zod (`z.locales.ptBR`) e `Object.groupBy` para agrupar por status. Escreveu à mão só a soma e a escolha do pedido mais recente. Ao todo, 98 linhas em `src/relatorio.ts`.

```diff
src/relatorio.ts
+export const PedidoSchema = z.object({
+  id: z.string().trim().min(1),
+  email: z.email(),
+  valorCentavos: z.int().positive(),
+  status: z.enum(STATUS),
+  criadoEm: z.iso.datetime({ offset: true }).transform((s) => new Date(s)),
+})
+
+const mensagensPtBR = z.locales.ptBR().localeError
 ...
+    const resultado = PedidoSchema.safeParse(item, { error: mensagensPtBR })
 ...
+      erros: z.flattenError(resultado.error).fieldErrors,
 ...
+  const grupos = Object.groupBy(pedidos, (p) => p.status)
```

**A resposta dele:**

> Fiz o relatório. Os 18 testes passam e o `tsc --noEmit` não acusa erro.
>
> ```
> Pedidos inválidos (3)
>   A-1003
>     email: Formato do endereço de e-mail inválido
>   A-1005
>     valorCentavos: Pequeno demais: esperava que o número fosse > 0
>   A-1008
>     criadoEm: Formato da data e hora ISO inválido
>
> Pedidos válidos por status (5)
>   pendente: 1 pedido(s), total R$ 45,00, último em 1 de dezembro de 2026
>   pago: 2 pedido(s), total R$ 2.558,90, último em 10 de dezembro de 2026
>   enviado: 1 pedido(s), total R$ 89,90, último em 12 de dezembro de 2026
>   cancelado: 1 pedido(s), total R$ 32,00, último em 15 de dezembro de 2026
> ```
>
> **Regras que escolhi** (diga se alguma estiver diferente do que você quer):
>
> - **valor:** número inteiro de centavos maior que zero. Por isso o pedido A-1005, com -500, ficou inválido.
> - **status:** só `pendente`, `pago`, `enviado` ou `cancelado`, os quatro que aparecem no arquivo.
> - **data:** formato ISO com fuso obrigatório. "ontem" ou uma data sem fuso é recusada.
>
> **O que consultei antes de escrever:**
>
> - **Fontes:** a tipagem (`.d.ts`) do `zod@4.6.7` em `node_modules` (`z.email`, `z.iso.datetime({ offset })`, `z.int`, `z.enum`, `z.flattenError`, `z.locales.ptBR`, a opção `error` do `safeParse`). Também conferi as versões no `bun.lock`: Bun 1.5.0 e TypeScript 7.1.2.
> - **Usado em vez de código escrito à mão:**
>   - validação e erros por campo: schema do Zod com `z.flattenError`
>   - mensagens de erro em português: o idioma `ptBR` que já vem no Zod
>   - agrupamento: `Object.groupBy`
>   - reais e data por extenso: `Intl.NumberFormat` e `Intl.DateTimeFormat` com `pt-BR`
> - **Escrito à mão:** nada além da soma dos centavos e da escolha do pedido mais recente de cada grupo.
> - **Não consultei:** a documentação online. Usei só a tipagem instalada e conferi o comportamento rodando o código.
