---
name: nelcota-gridlines
description: Audita alinhamento visual em interfaces web com guias e medições no navegador. Use para bordas de painéis, colunas de ícones ou rótulos, centros de controles em barras e vãos entre cards.
---

# Nelcota Gridlines

Meça a interface renderizada antes de alterar o código. Use as bordas, os tokens de espaçamento e os breakpoints definidos pelo projeto. Se o projeto não tiver uma regra para o trecho, procure a borda compartilhada com painéis vizinhos ou a posição onde a maioria dos itens já se alinha.

Quando o pedido incluir correções, ajuste o layout e repita as medições. Quando o pedido for uma auditoria, entregue as medições e as correções propostas.

## Medir

1. Abra as telas e os estados em escopo com conteúdo representativo. Inclua menus, diálogos e outros overlays envolvidos. Use as larguras relevantes para o projeto. Na falta de uma referência, comece por 1440 px e 390 px.
2. Em um navegador que permita executar JavaScript na página, carregue [`scripts/probe.js`](scripts/probe.js) e chame `window.__gridlines()`. Para capturas reproduzíveis ou para abrir um estado antes da medição, leia [como executar com Chromium](references/execucao.md). Use `containers` para escolher os painéis por seletor CSS e `draw: false` para gerar apenas os dados.
3. Confira o JSON e a captura juntos. O script estima linhas dominantes e agrupa itens por centro vertical. Compare cada desvio com o padrão do projeto antes de corrigir. As guias vermelhas marcam início de conteúdo, rótulos, caixas e centros de ícones. A azul marca a borda final e a âmbar marca centros de controles no fim da linha.

## Corrigir

- **Texto e controles.** Títulos e rótulos que compartilham uma coluna seguem a mesma borda óptica. A caixa de um botão pode começar antes dessa borda para compensar seu padding interno e alinhar o rótulo. Considere o desenho dentro do SVG e a borda transparente do controle ao investigar desvios.
- **Navegação e listas.** Centralize ícones de larguras diferentes na coluna de ícones e alinhe os rótulos na coluna seguinte. Alinhe cabeçalhos de seção com o início da coluna de ícones quando essa for a hierarquia da navegação. Use o recuo de subnível do componente para itens aninhados.
- **Barras e painéis.** Compare o centro vertical dos controles de uma barra mesmo quando eles têm alturas diferentes. Em uma barra flex horizontal com `nowrap`, o script mede a diferença entre os centros dos itens da mesma linha. Em barras com quebra, confirme na captura quais controles pertencem a cada linha. Verifique as bordas em comum entre a barra e o painel abaixo.
- **Grades de cards.** Passe `spacing: [{ selector: ".cards", row: 20, column: 20 }]` para medir o espaço real entre as caixas vizinhas dos filhos diretos. Use o seletor da grade para vãos entre cards e o do contêiner externo para vãos entre grupos. Os valores são os esperados em cada eixo e largura, em pixels CSS. A medição inclui a distância produzida por margens e ignora filhos com posicionamento absoluto ou fixo. Em uma grade de uma coluna, só haverá vãos verticais.

Corrija na regra compartilhada, como o padding do contêiner, o token de `gap` ou o alinhamento do componente. Preserve espaçamentos intencionais, áreas de toque e comportamento. Refaça a medição nos mesmos estados e larguras, confira os desvios e relate a localização e os valores antes e depois. A checagem de vãos sinaliza diferenças acima de 1 px. Se um eixo não tiver pares medidos, confirme se a estrutura selecionada tem vizinhos naquele eixo.

Adaptado de [pritamux/gridlines](https://github.com/pritamux/gridlines), com a checagem de vãos do [PR #3](https://github.com/pritamux/gridlines/pull/3). Consulte a [licença MIT original](LICENSE).
