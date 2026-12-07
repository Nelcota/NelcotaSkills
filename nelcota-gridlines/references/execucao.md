# Executar a auditoria

`scripts/audit.mjs` abre a URL em Chromium com Playwright, executa o script de medição e grava um PNG em escala 2× e um relatório JSON. Use as dependências já disponíveis no projeto ou instale Playwright em uma pasta temporária.

Os comandos abaixo partem da raiz de `NelcotaSkills`. Ao usar uma cópia instalada, aponte para a pasta que contém o `SKILL.md` de Gridlines.

## PowerShell

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-gridlines-pw'
npm.cmd install --prefix $env:PW_DIR playwright
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium

$gallery = [Uri]::new((Resolve-Path './nelcota-gridlines/examples/card-gallery.html').Path).AbsoluteUri
$env:SPACING = '[{"selector":".gallery","row":20},{"selector":".cards","row":20,"column":20}]'
node ./nelcota-gridlines/scripts/audit.mjs $gallery .gridlines 1440
Remove-Item Env:SPACING
```

## Bash

```bash
pw_dir="$(mktemp -d)"
npm install --prefix "$pw_dir" playwright
node "$pw_dir/node_modules/playwright/cli.js" install chromium

gallery="$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; console.log(pathToFileURL(process.argv[1]).href)' ./nelcota-gridlines/examples/card-gallery.html)"
PW_DIR="$pw_dir" SPACING='[{"selector":".gallery","row":20},{"selector":".cards","row":20,"column":20}]' \
  node ./nelcota-gridlines/scripts/audit.mjs "$gallery" .gridlines 1440
```

A galeria de exemplo tem um vão de 32 px entre grupos no desktop, com 20 px esperados. A 390 px, use `row: 10` para os dois seletores. Os desvios de vãos aparecem em magenta na captura e no campo `spacing.gaps` do JSON. Para ver apenas a análise de alinhamento, abra [`examples/sidebar.html`](../examples/sidebar.html) e execute sem `SPACING`.

Se um seletor de espaçamento não encontrar nenhum contêiner, a auditoria avisa no terminal e segue com as regras que encontraram correspondências. No navegador interativo, o mesmo aviso aparece no console.

## Opções

| Opção | Uso |
|---|---|
| `PW_DIR` | Pasta que contém `node_modules/playwright`. O padrão é o diretório atual. |
| `CHROMIUM_PATH` | Caminho de um executável Chromium já disponível. |
| `CONTAINERS` | Seletores CSS para a análise de alinhamento. |
| `SPACING` | Array JSON de regras com `selector` e pelo menos um eixo, `row` ou `column`. |
| `SCHEME` | `light` ou `dark` para emular a preferência de tema. |
| `SETTLE_MS` | Tempo de espera em milissegundos após carregar a página. O padrão é 3000. |
| `TAG` | Sufixo para distinguir as capturas, por exemplo, `antes` ou `depois`. |

Passe um arquivo `prep.mjs` como último argumento após a largura para abrir um estado antes da medição. O arquivo exporta uma função padrão `async (page) => { … }` que aguarda o estado desejado. Mantenha as capturas e os relatórios de trabalho fora do controle de versão.
