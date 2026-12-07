---
name: nelcota-modern-typescript
description: Orienta implementação, revisão e modernização de TypeScript, incluindo modelagem de tipos, validação de dados, ESM, tsconfig e tooling. Use para escolher recursos da linguagem e ajustar código ou configuração ao compilador e ao runtime do projeto.
---

# Nelcota Modern TypeScript

O objetivo desta skill é evitar que você escreva TypeScript "de tutorial antigo". Muito do que está nos dados de treino (enums, namespaces, `ts-node`, `moment`, `lodash` para tudo, `require`, `baseUrl`, `experimentalDecorators`) é legado. A linguagem, o runtime e o ecossistema mudaram bastante — use o que existe hoje.

## Panorama atual (referência de versões)

| Peça | Estado em dez/2026 |
|---|---|
| TypeScript | **Padrão dos exemplos: TS 7.1 RC**. A versão 7.1 oferece `es2026` em `target` e `lib`, atributos de importação em declarações de módulos e a nova API do compilador. Confira os recursos experimentais na versão escolhida. [Notas da Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/) |
| Node.js | **Padrão: Node 26** (Active LTS desde out/2026). Node 24 está em Maintenance LTS — mínimo aceitável, não alvo para projeto novo. Type stripping nativo (rodar `.ts` direto), `require(esm)`, `Temporal` global, `using`/`await using`, `--env-file`, `--watch`, `node:test`. |
| JavaScript | **ES2026** (`lib: es2026`): `Error.isError`, `Array.fromAsync`, `Math.sumPrecise`, `Iterator.concat`, `Map/WeakMap.getOrInsert(Computed)`, `Uint8Array.fromBase64/toBase64/fromHex/toHex`, `JSON.rawJSON`, `using`/`await using`/`DisposableStack`. Sobre o ES2025 (Iterator helpers, métodos de `Set`, `Promise.try`, `RegExp.escape`, import attributes/JSON modules). **Só em `lib: esnext`** (já nos runtimes atuais, mas fora do `es2026` do TS): `Temporal`. Propostas em `esnext`: `Promise.allKeyed`, `Iterator.zip`, `.chunks()`, `import source`, `import … with { type: "text" \| "bytes" }`. |

**Versão em projetos novos ou migrações.** Confira `npm view typescript dist-tags` e a compatibilidade do runtime e das ferramentas. Para reproduzir os exemplos de 7.1 enquanto estiver em pré-lançamento, use a tag `rc` e indique essa condição. Use `latest` quando a versão estável oferecer os recursos necessários.

Em código existente, parta das versões em `package.json`, no lockfile e no `tsconfig.json`. Indique quando o recurso pedido exigir upgrade.

## Princípios

1. **Tipos descrevem a realidade; o runtime valida as fronteiras.** Dentro do sistema, confie nos tipos. Nas fronteiras (HTTP, env, arquivos, filas, `JSON.parse`, `localStorage`), valide com um schema (Zod 4, Valibot ou ArkType — todos implementam *Standard Schema*) e derive o tipo do schema. Nunca `as MeuTipo` em dado externo.
2. **Só sintaxe apagável.** Use `erasableSyntaxOnly: true`: nada de `enum`, `namespace` com valor, parameter properties (`constructor(private x)`) ou `import x = require()`. Isso permite rodar o código direto no Node, Bun e Deno sem transpilar, e mantém TS como "JS + tipos".
3. **ESM puro.** `"type": "module"`, `import`/`export`, `verbatimModuleSyntax: true`, `import type` para tipos. CommonJS só para compatibilidade com algo que você não controla.
4. **Inferência primeiro, anotação nas bordas.** Anote parâmetros, retornos de funções exportadas (APIs públicas) e estruturas de dados centrais. Deixe o compilador inferir o resto. Prefira `satisfies` a `as` e a anotações que alargam o tipo.
5. **Estados impossíveis não compilam.** Modele com *discriminated unions* e verificação exaustiva (`never`), não com flags booleanas e campos opcionais soltos.
6. **Plataforma antes de dependência.** `fetch`, `structuredClone`, `crypto.randomUUID()`, `Temporal`, `Object.groupBy`, `AbortSignal.timeout`, `util.parseArgs`, `util.styleText`, `fs.glob` — tudo nativo. Uma dependência precisa justificar sua existência.
7. **Funções e dados > hierarquias de classes.** Composição de funções, objetos simples e módulos. Classes são ok quando há estado encapsulado + identidade (ex.: um client com conexão), não como default.
8. **Imutável por padrão.** `const`, `readonly`, `as const`, métodos que não mutam (`toSorted`, `toSpliced`, `with`, `toReversed`).

## Regras rápidas

- `unknown` em vez de `any`. `any` só com comentário explicando por quê.
- Sem `!` (non-null assertion) para "calar" o compilador; trate o caso ou mude o tipo.
- `type` para unions/aliases/tipos derivados; `interface` para formas de objeto que serão estendidas. Seja consistente no projeto. Nada de prefixo `I`.
- Objetos `as const` + union de valores no lugar de `enum`.
- Erros: `throw new Error(msg, { cause })`, classes de erro com `name` específico; ou `Result` para falhas esperadas do domínio. Em `catch (e)`, `e` é `unknown` — use `Error.isError(e)` / `instanceof`.
- Async: sempre propague `AbortSignal`; nada de `Promise` solta (lint `no-floating-promises`); `Promise.withResolvers()` em vez de capturar `resolve` à mão.
- Recursos que precisam ser fechados (arquivos, locks, conexões, spans): `using` / `await using` com `Symbol.dispose`/`Symbol.asyncDispose`.
- Datas: `Temporal` (nativo no Node 26 e navegadores atuais; polyfill `temporal-polyfill` onde faltar). Não use `moment`; evite `Date` para lógica de calendário.
- Em projetos Node que executam TypeScript diretamente, use a extensão real, como `./user.ts`. Se o mesmo código emitir JavaScript para publicação, configure `rewriteRelativeImportExtensions`. Em projetos que emitem JavaScript e referenciam o resultado com `.js`, preserve a convenção existente. Com bundler, siga a resolução configurada no projeto.
- Decorators: só os decorators padrão TC39 (TS 5.0+). `experimentalDecorators` + `emitDecoratorMetadata` é legado.

## Quando ler cada referência

Leia apenas o arquivo relevante para a tarefa:

- **`references/tsconfig-and-tooling.md`** — criar/ajustar `tsconfig.json`, `package.json`, scripts, rodar TS direto no Node, escolher lint/test/build, migrar para TS 7 ou ESM.
- **`references/type-system.md`** — recursos modernos do sistema de tipos: `satisfies`, `const` type parameters, `NoInfer`, type predicates inferidos, branded types, template literal types, utilitários, unions exaustivas.
- **`references/patterns.md`** — patterns de aplicação: validação na fronteira, Result/erros, modelagem de estado, injeção de dependência sem framework, async/cancelamento, resource management, iteradores, Temporal, organização de módulos.
- **`references/legacy-to-modern.md`** — tabela "não faça → faça" para revisar ou modernizar código existente. Use ao fazer code review ou refatoração.

## Trabalhando em código existente

Modernizar não é reescrever tudo. Ao editar um projeto existente:

- Siga as convenções que já existem (estilo, lib de validação, test runner) a menos que o usuário peça mudança.
- Código **novo** deve usar os padrões desta skill, desde que a configuração do projeto suporte.
- Se você notar padrões legados fora do escopo da tarefa, mencione-os em uma lista curta no fim em vez de refatorar sem pedir.
- Se um recurso exigir upgrade (ex.: `using` precisa de `lib: es2026`; `Temporal` precisa de `lib: esnext` e Node 26/navegador atual ou polyfill), diga isso explicitamente.

## Formato de saída em revisões

Ao revisar código TS, agrupe os apontamentos por impacto:

1. **Correção / segurança de tipos** (bugs reais, `any` vazando, `as` em dado externo, promises soltas)
2. **Modelagem** (estados impossíveis representáveis, tipos frouxos)
3. **Modernização** (legado → moderno, com o trecho corrigido)
4. **Estilo** (só se relevante)

Para cada item: o problema em uma linha, o porquê, e o código corrigido.
