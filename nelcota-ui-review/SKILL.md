---
name: nelcota-ui-review
description: Revisa o acabamento de interfaces web por dimensão, com verificação no navegador. Use para revisar a tela ou um aspecto do uso, como foco, estados de controles, menus, contraste, temas, responsividade, animações ou scroll.
---

# Nelcota UI Review

Interfaces ficam com cara de "padrão do navegador" porque ninguém revisou os estados que não aparecem no caminho feliz: o hover, o foco por teclado, o botão ocupado, o campo somente leitura, o tema escuro, o scroll com teclado, a pinça do trackpad. Esta skill revisa essas camadas uma de cada vez, mede antes de mudar e prova cada correção no navegador.

## Princípios

1. **Uma dimensão por rodada.** Escolha a dimensão pedida ou use a ordem abaixo. Percorra as telas em escopo, registre os achados e corrija quando o pedido incluir mudanças.
2. **Evidência observável.** Meça contraste e alinhamento ou reproduza uma sequência de cliques e teclas. Ao corrigir, compare o resultado antes e depois.
3. **Temas e larguras.** Verifique os temas e tamanhos de tela relevantes ao pedido. Para uma revisão ampla de um app responsivo com dois temas, cubra claro, escuro, desktop e 320–390 px. Use `forced-colors: active` quando a dimensão envolver bordas, foco ou estado.
4. **Corrigir na fonte, não no sintoma.** Um token errado se corrige no token; um componente que diverge volta a usar a regra comum. Nada de sobrescrever caso a caso.
5. **As regras do projeto mandam.** Paleta, fontes, escala tipográfica, proibições (sem animação, sem divisórias, sem pills…) vêm do `CLAUDE.md`/`AGENTS.md` do projeto. Esta skill diz *o que* revisar; o projeto diz *qual é o padrão*.
6. **Plataforma primeiro.** `:focus-visible`, `:user-invalid`, `light-dark()`, `accent-color`, `scrollbar-color`, `scrollbar-gutter`, `<dialog>`, Popover API, `text-wrap: balance`, `field-sizing`. Biblioteca só quando o nativo não resolve.

## Ordem das dimensões

Cada camada depende da anterior: não adianta acertar sombras com a paleta errada, nem espaçamento com a tipografia em `px`.

| # | Dimensão | Pergunta central |
|---|---|---|
| 1 | Padrões do navegador | Sobrou algum controle com a cara do sistema (select, scrollbar, seleção, autofill, spinners, botão de limpar busca)? |
| 2 | Hover, foco e pressionado | Todo controle reage ao ponteiro, ao teclado e ao clique, com o mesmo anel de foco? |
| 3 | Desabilitado, ocupado e somente leitura | Um controle indisponível parece e se comporta como indisponível? |
| 4 | Placeholder, loading e estados vazios | Toda espera, ausência e escolha vazia tem um estado próprio e anunciado? |
| 5 | Erros e alertas | Erro e sucesso se distinguem sem depender só da cor? |
| 6 | Tooltips e dialogs | Dicas e modais seguem o estilo do app, prendem o scroll e voltam o foco? |
| 7 | Menus e popovers | Todos os painéis flutuantes têm o mesmo painel, item, raio e distância do gatilho? |
| 8 | Tabelas e listas | Linhas e cards acendem no foco, a tabela tem nome, texto cortado pode ser lido inteiro? |
| 9 | Formulários e bordas de campo | Campos parecem campos (borda 3:1), têm hover, e o somente leitura não parece editável? |
| 10 | Botões e links | Links têm a cor do texto e um sinal além da cor; botões têm hierarquia clara? |
| 11 | Ícones e imagens | Ícones não encolhem ao lado de texto longo; imagens têm tamanho, `alt` e proporção? |
| 12 | Tipografia | Tamanhos em `rem`, line-height sem unidade, quebra equilibrada, inputs ≥ 16 px no celular? |
| 13 | Cores e contraste | Texto, indicadores de estado e gráficos essenciais atendem ao contraste aplicável? |
| 14 | Sombras e elevação | Há poucos níveis de elevação, com significado, e as sombras aparecem no tema escuro? |
| 15 | Espaçamento e alinhamento | Títulos, listas e controles se alinham numa mesma borda; o ritmo vertical é consistente? |
| 16 | Animações e transições | Cada movimento tem propósito e respeita `prefers-reduced-motion` (ou o projeto proíbe animação)? |
| 17 | Cursores e scroll | O cursor diz o que vai acontecer; o foco nunca some sob um header fixo; o layout não pula? |
| 18 | Gestos de canvas | Em superfícies com pan e zoom, dois dedos movem e a pinça faz zoom, como nas ferramentas de design? |

O detalhe de cada dimensão, com as regras e as armadilhas já encontradas, está em **`references/checklist.md`**. Leia a seção da dimensão antes de começar a rodada.

Referências:

- **`references/checklist.md`**: regras e armadilhas por dimensão.
- **`references/verification.md`**: scripts para medir no console do navegador durante a revisão.
- **`references/automation.md`**: checagens em Playwright para que a revisão não regrida.

## Fluxo de uma rodada

1. **Inventário.** Liste os componentes e telas afetados pela dimensão (`grep` por classes, seletores, componentes). Inclua os estados raros: vazio, erro, carregando, somente leitura, desabilitado, selecionado, item ativo de menu.
2. **Medição no navegador.** Abra o app, percorra as telas e meça com os scripts de **`references/verification.md`**. Anote cada achado com o número (`borda do campo 1,3:1 no claro`).
3. **Correção.** Uma regra comum por problema. Prefira tokens e seletores de estado (`:hover`, `:focus-visible`, `:active`, `[aria-disabled="true"]`, `[aria-busy="true"]`, `:read-only`, `[data-state]`) a classes novas.
4. **Verificação.** Após corrigir, repita as medições nos cenários em escopo. Navegue com teclado quando a mudança envolver foco ou interação.
5. **Automação.** Use a suíte existente ou o modelo em **`references/automation.md`** quando a tarefa pedir testes ou quando um teste cobrir uma regressão específica.
6. **Relato.** Indique onde o problema ocorre, a evidência e o ajuste proposto. Inclua o resultado depois da correção, quando houver, e informe os cenários sem verificação.
7. **Commit.** Quando solicitado, agrupe mudanças por dimensão ou correção lógica.

## Regras rápidas

- Foco: um único estilo de `outline` (nunca `box-shadow`/`ring`, que somem em forced colors), com `outline-offset`, contraste 3:1, e que não vaze sobre itens vizinhos em menus nem seja cortado por `overflow: hidden`.
- Hover só onde há ponteiro fino: `@media (hover: hover)`, para não grudar no toque.
- Use `aria-disabled="true"` quando um controle indisponível precisar continuar focável e bloqueie sua ativação por mouse e teclado. Use `aria-busy="true"` para sinalizar atualização em andamento. Decida se a ação fica indisponível durante a espera conforme o fluxo.
- Para WCAG AA, meça 4,5:1 para texto comum e 3:1 para texto grande. Meça 3:1 para indicadores essenciais de controles ativos e gráficos, contra a cor adjacente. Calcule com a cor composta quando houver transparência. [Contraste de texto](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Contraste não textual](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Paleta: poucos tons neutros por tema, declarados uma vez com `light-dark()`. Tons "quase iguais" viram o mesmo token.
- Elevação: dois níveis bastam (no plano e sobreposto). Overlays no tema escuro precisam de uma borda de 1 px, porque sombra escura sobre fundo escuro não aparece.
- Uma borda de alinhamento (`--page-inset`) para a página inteira; valores fora da grade só quando corrigem alinhamento óptico, e com comentário.
- `scroll-padding` vai no elemento que *de fato* rola, não no `html`.
- Inputs de texto com `font-size` ≥ 16 px em telas pequenas, senão o iOS dá zoom no foco.
- Ícone dentro de flex: `flex: none`, senão encolhe ao lado de texto longo.

## O que não fazer

- Não "revisar tudo de uma vez" num commit gigante.
- Não esconder o anel de foco com `outline: none` sem substituto.
- Não usar `title` como única dica de um botão só com ícone; ele precisa de `aria-label`.
- Não adicionar animação, sombra, borda ou cor nova para "resolver" uma hierarquia confusa: primeiro tire o que sobra.
- Não confiar em print: medir. Não confiar em um tema só: os dois.
