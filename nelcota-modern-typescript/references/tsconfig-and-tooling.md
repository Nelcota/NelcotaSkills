# tsconfig, package.json e tooling

## Sumário
1. Escolha o perfil do projeto
2. tsconfig — app Node rodando `.ts` direto
3. tsconfig — biblioteca publicada
4. tsconfig — frontend com bundler
5. package.json moderno
6. Rodar, testar, lintar
7. Migração para TS 7.x
8. Opções que você não deve mais usar

---

## 1. Escolha o perfil

| Perfil | `module` | Emite JS? | Imports relativos |
|---|---|---|---|
| App/script Node (Node 26) | `nodenext` | Não — Node executa `.ts` | `./x.ts` |
| Biblioteca npm | `nodenext` | Sim (`.js` + `.d.ts`) | `./x.ts` + `rewriteRelativeImportExtensions` |
| Frontend (Vite etc.) | `preserve` | Não — o bundler cuida | sem extensão ou `./x.ts` |

## 2. App Node rodando `.ts` direto

O Node executa TypeScript removendo os tipos (type stripping). Ele **não** faz type-check e **ignora** o tsconfig — o `tsc` vira só verificador. Também **não** lê `.ts` dentro de `node_modules`: dependências precisam publicar JS.

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "target": "es2026",           // padrão (TS 7.1); só use "es2025" se o projeto estiver preso na 7.0
    "lib": ["esnext"],              // es2026 + Temporal (Temporal não está em es2026)
    "module": "nodenext",
    "types": ["node"],              // TS 6+: types é [] por padrão
    "noEmit": true,
    "allowImportingTsExtensions": true,

    // segurança de tipos
    "strict": true,                 // padrão no TS 6+, mas deixe explícito
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,

    // compatível com type stripping
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,

    "noUncheckedSideEffectImports": true,
    "resolveJsonModule": true,
    "skipLibCheck": true
  },
  "include": ["src", "test"]
}
```

Por quê:
- `erasableSyntaxOnly` rejeita construções TypeScript que exigem transformação, como `enum`, `namespace` com valor e parameter properties. Verifique também se a versão do Node oferece suporte à sintaxe JavaScript, às APIs e aos imports usados.
- `verbatimModuleSyntax` força `import type` para tipos; o que não é `import type` permanece no JS. É exatamente o que o type stripping espera.
- `noUncheckedIndexedAccess` faz `arr[i]` e `record[key]` serem `T | undefined` — pega uma classe inteira de bugs.
- `exactOptionalPropertyTypes` diferencia "ausente" de "presente com `undefined`".

## 3. Biblioteca publicada

```jsonc
{
  "compilerOptions": {
    "target": "es2026",           // padrão (TS 7.1); só use "es2025" se o projeto estiver preso na 7.0
    "lib": ["es2026"],              // lib publicada: evite depender de esnext; troque por esnext só se exigir Temporal
    "module": "nodenext",
    "types": ["node"],
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "isolatedDeclarations": true,   // exige tipos explícitos em exports → .d.ts rápidos e estáveis
    "rewriteRelativeImportExtensions": true, // escreve ./x.ts, emite ./x.js
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

Build: `tsc` (com TS 7 é rápido o suficiente para a maioria) ou `tsdown` quando precisar de bundle/múltiplos formatos. Publique ESM; só gere CJS se tiver consumidores que exigem — Node 22.12+/24 já faz `require(esm)`.

## 4. Frontend com bundler

```jsonc
{
  "compilerOptions": {
    "target": "es2026",           // padrão (TS 7.1); só use "es2025" se o projeto estiver preso na 7.0
    "lib": ["esnext", "dom"],       // dom já inclui dom.iterable/asynciterable desde o TS 6
    "module": "preserve",           // implica moduleResolution: bundler
    "noEmit": true,
    "jsx": "react-jsx",             // se aplicável
    "types": ["vite/client"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

## 5. package.json moderno

```jsonc
{
  "name": "@acme/orders",
  "type": "module",
  "engines": { "node": ">=26" },     // ">=24" só se precisar suportar a LTS em manutenção
  "imports": {
    "#/*": "./src/*"                // import { x } from "#/domain/order.ts"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "dev": "node --watch --env-file-if-exists=.env src/main.ts",
    "start": "node src/main.ts",
    "typecheck": "tsc",
    "test": "node --test",          // ou "vitest"
    "lint": "eslint ."              // ou biome / oxlint
  },
  "devDependencies": {
    "typescript": "7.1.1-rc",      // versão para reproduzir os exemplos de TS 7.1 RC
    "@types/node": "^26"             // mesma major do Node alvo
  }
}
```

- Aliases internos: use `"imports"` (subpath imports, padrão do Node) em vez de `baseUrl` + `paths`. Funciona no runtime **e** no TS sem plugin de bundler.
- `"exports"` sempre com condição `"types"` primeiro.
- Gerenciador: pnpm (com `catalog:` em monorepos) ou o que o projeto já usar.

## 6. Rodar, testar, lintar

| Tarefa | Moderno | Legado a evitar |
|---|---|---|
| Executar `.ts` | `node file.ts`; `tsx` só se precisar de `enum`/decorators/paths | `ts-node`, `ts-node-dev`, `babel-node` |
| Watch | `node --watch` | `nodemon` |
| Env | `node --env-file=.env` / `process.loadEnvFile()` | `dotenv` |
| CLI args | `util.parseArgs` | `yargs`/`commander` para CLIs simples |
| Testes | `node:test` + `node:assert` ou **Vitest** | Jest + `ts-jest`/Babel |
| Type-check | `tsc` (TS 7) em CI e pre-push | confiar só no editor |
| Lint | `typescript-eslint` com flat config (`eslint.config.ts`) e linting tipado (`projectService: true`), ou Oxlint (type-aware) / Biome | `.eslintrc`, TSLint |
| Format | Prettier ou Biome | — |
| Build lib | `tsc` ou `tsdown` | `rollup` + 5 plugins, `tsup` em projetos novos |

Regras de lint que valem ouro: `no-floating-promises`, `no-misused-promises`, `switch-exhaustiveness-check`, `no-unnecessary-condition`, `consistent-type-imports`, `no-explicit-any`, `prefer-nullish-coalescing`.

## 7. Migração para TS 7.x

1. Veja as versões disponíveis: `npm view typescript dist-tags` (`latest` = estável, `beta`/`rc` = próxima, `next` = nightly).
2. Se vier de TS ≤ 5, passe pelo TS 6 e zere os avisos de depreciação (não use `ignoreDeprecations` como solução final).
3. Corrija: `baseUrl` → `paths` relativos ou `"imports"`; `moduleResolution: node` → `nodenext`/`bundler`; adicione `"types": [...]` explícito; revise `rootDir`.
4. Instale a versão 7.x compatível com o runtime e o tooling. Use `npm i -D typescript@rc` para avaliar a 7.1 RC e confirme a versão que essa tag resolve antes de instalar.
5. Use `target`/`lib` `es2026` (padrão com a 7.1).
6. **API do compilador:** a 7.0 não tinha API programática; a **7.1 trouxe uma nova**, em entry points (`typescript/sync`, `typescript/async`, `typescript/fs`, `typescript/ast`, `typescript/ast/factory`). Ela é diferente da API antiga do TS 5/6 e seus objetos (`API`, `Program`, `Snapshot`) são `Disposable` — use `using`. Ferramentas que ainda usam a API antiga podem precisar do pacote de compatibilidade `@typescript/typescript6` lado a lado até migrarem. **Confira antes de instalar**, principalmente: o linting tipado do `typescript-eslint`, ts-morph/codegen, e o tooling de Vue/Svelte/Angular. Se algum quebrar, mantenha o `tsc` 7.1 para type-check e o TS 6 só para a ferramenta — não volte o projeto inteiro para o 6.

```ts
import { API } from "typescript/sync";

using api = new API();
using program = api.createProgram(["src/main.ts"], { strict: true, noEmit: true });
const diagnostics = program.getSemanticDiagnostics();
```

## 8. Opções que você não deve mais usar

- `baseUrl` (removido no 7), `moduleResolution: "node"`/`"node10"`/`"classic"`
- `target: "es5"`/`"es3"`, `downlevelIteration`
- `module: "amd" | "umd" | "system"`, `outFile`
- `experimentalDecorators`, `emitDecoratorMetadata` (exceto se um framework legado obrigar)
- `esModuleInterop: false`, `allowSyntheticDefaultImports: false`
- `importsNotUsedAsValues`, `preserveValueImports` (substituídos por `verbatimModuleSyntax`)
- `suppressImplicitAnyIndexErrors`, `keyofStringsOnly`, `noStrictGenericChecks`
