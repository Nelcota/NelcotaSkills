# Checklist por dimensão

Cada seção traz o que verificar, a regra e as armadilhas já encontradas em revisões reais. Leia só a seção da rodada atual.

## Sumário
1. Padrões do navegador
2. Hover, foco e pressionado
3. Desabilitado, ocupado e somente leitura
4. Placeholder, loading e estados vazios
5. Erros e alertas
6. Tooltips e dialogs
7. Menus e popovers
8. Tabelas e listas
9. Formulários e bordas de campo
10. Botões e links
11. Ícones e imagens
12. Tipografia
13. Cores e contraste
14. Sombras e elevação
15. Espaçamento e alinhamento
16. Animações e transições
17. Cursores e scroll
18. Gestos de canvas

---

## 1. Padrões do navegador

Verifique, nos dois temas:

- `<select>`: seta, fundo e lista. Onde houver suporte, `appearance: base-select` com `::picker(select)` estilizado; senão `appearance: none` com seta própria. Alinhe o texto do select com o dos inputs ao lado.
- Scrollbars: `scrollbar-color` e `scrollbar-width: thin` com tons da paleta, não o cinza do sistema no tema escuro.
- Seleção de texto: `::selection` com cor da paleta e contraste.
- Autofill: `:autofill` / `:-webkit-autofill` troca o fundo por amarelo ou azul. Neutralize com `box-shadow` inset da cor do campo e `-webkit-text-fill-color`.
- `input[type="search"]`: o botão de limpar (`::-webkit-search-cancel-button`) e a decoração.
- `input[type="number"]`: os spinners (`::-webkit-inner-spin-button`, `appearance: textfield`). Para códigos (CEP, CPF, cartão) nem use `type="number"`.
- Checkbox, radio, range, progress: `accent-color` com a cor da marca resolve a maioria.
- `color-scheme: light dark` no `:root`, para controles nativos e scrollbars seguirem o tema.
- Placeholders: cor própria com contraste suficiente para leitura, mas distinguível de valor preenchido.

## 2. Hover, foco e pressionado

- **Um anel de foco para o app inteiro.** `:focus-visible { outline: 2px solid <cor>; outline-offset: 2px }`. Nada de anel da marca num controle e da tinta em outro.
- Nunca `box-shadow` ou `ring` como foco: some em `forced-colors`.
- Itens de menu e listas densas: use `outline-offset` negativo, senão o anel vaza sobre os vizinhos.
- Containers com `overflow: hidden` cortam o anel dos filhos. Dê folga (padding) ou anel interno.
- Elemento selecionado e focado ao mesmo tempo: o estilo de seleção não pode esconder o foco.
- Hover dentro de `@media (hover: hover)` para não grudar após um toque.
- `:active` em todos os controles (um leve escurecimento ou deslocamento), sem animação se o projeto proíbe.
- Linhas e cards clicáveis acendem também em `:focus-within`/`:has(:focus-visible)`, não só no hover.
- Teste: navegue a tela inteira só com Tab e Shift+Tab. Todo destino recebe foco visível, na ordem lógica.

## 3. Desabilitado, ocupado e somente leitura

- Controles indisponíveis têm indicação visual e bloqueiam ativação. O estado `aria-busy` indica atualização, e só deve bloquear a ação quando o fluxo exigir.
- Prefira `aria-disabled` a `disabled` em botões que precisam continuar focáveis (submit enquanto salva, limites atingidos com dica).
- Cursor: `default` em desabilitado. `not-allowed` é ruído; `wait` só se a página inteira está bloqueada.
- **Armadilha:** `select:read-only` casa **sempre** (select não tem `readonly`), então qualquer estilo de somente leitura aplicado assim deixa todos os selects apagados. Use `[aria-readonly="true"]` ou `:disabled`.
- Campo somente leitura (e-mail da conta) não pode parecer editável: sem borda de campo ativa, sem hover.

## 4. Placeholder, loading e estados vazios

- Tela pendente nunca em branco: fallback do Suspense com a forma da tela (esqueleto escondido de leitores de tela) ou um indicador com nome acessível ("Carregando").
- `aria-busy="true"` vai na região que carrega, **não** na live region: uma live region ocupada não é lida.
- Live regions (`role="status"`, `aria-live="polite"`) existem no DOM antes do texto mudar.
- Indicadores de salvamento: um estado por situação (salvando, salvo, erro), com cor e texto próprios. Não deixe o indicador na cor da marca durante um erro.
- Estado vazio de lista: uma frase do que é a tela e a ação principal. Canvas vazio: uma dica de por onde começar.
- Escolha vazia ("Sem conexão", "Nenhum grupo") não pode parecer um valor escolhido: tom apagado ou itálico, conforme a tipografia do projeto.

## 5. Erros e alertas

- Erro e sucesso diferem por cor **e** por ícone ou texto. Nunca só pela cor.
- Erro de formulário: no campo (`aria-invalid`, `aria-describedby`), e erros inesperados num alerta único (`role="alert"`) acima ou abaixo do envio.
- Ação que falhou nunca substitui a tela; o erro aparece junto da ação e o que foi digitado fica.
- Cor de erro com 4,5:1 sobre o fundo do alerta nos dois temas.

## 6. Tooltips e dialogs

- Botões só com ícone: `aria-label` sempre. Para a dica visual, `interestfor` + `popover="hint"` onde houver suporte, mantendo `title` como fallback.
- Dicas não podem ser a única forma de ver uma informação essencial.
- `<dialog>` aberto com `showModal()`. Fechamento por Esc, botão com ícone e clique fora (`closedby="any"` onde houver suporte). Foco volta ao gatilho.
- Dialog alto: `max-block-size` com scroll **dentro** do dialog e `overscroll-behavior: contain`, para a página de trás não rolar.
- Em `forced-colors`, o dialog perde a sombra: dê `border` ou `outline` transparente (vira linha visível nesse modo).

## 7. Menus e popovers

- Um único "painel flutuante": mesmo padding, raio, sombra, distância do gatilho, altura de item, ícone e anel de foco para menus, selects, comboboxes, popovers e date pickers.
- Item ativo/realçado visível em `forced-colors` (use `Highlight`/`HighlightText` ou `forced-color-adjust` com cuidado).
- Posicionamento com anchor positioning ou a lib de UI do projeto, com inversão quando não cabe.
- Alvos ≥ 24×24 px; itens de menu no celular perto de 44 px.

## 8. Tabelas e listas

- `<table>` com nome acessível (`<caption>` ou `aria-label`).
- Números com `tabular-nums` e alinhados à direita.
- Linha clicável: um `<a>`/`<button>` real esticado sobre a linha, não `onClick` no `tr`. A linha acende no hover **e** no foco.
- Texto cortado por reticências: forneça o texto completo (dica, `title`, ou expansão no foco).
- Cabeçalhos ordenáveis: botão dentro do `<th>`, `aria-sort` na coluna ordenada.

## 9. Formulários e bordas de campo

- Quando a borda ou o preenchimento identifica um campo ativo, meça 3:1 contra a cor adjacente. A mesma cor de uma divisória sutil pode ficar abaixo do mínimo.
- Hover do campo (borda mais forte) e foco com o anel comum.
- Todos os campos do app usam a mesma regra: busca, filtros, campos dentro de painéis e de nós de canvas também.
- Labels visíveis acima, "opcional" nos opcionais, `autocomplete` correto, `inputmode` para dígitos.
- Validação com `:user-invalid` ou após o primeiro blur, nunca enquanto digita pela primeira vez.

## 10. Botões e links

- Link no meio de texto: cor do texto com sublinhado (ou outro sinal além da cor). Link na cor da marca sobre fundo da marca some.
- Link de voltar e links secundários legíveis (contraste do texto, não do texto apagado).
- Hierarquia de botões: um primário por região; secundário e terciário distinguíveis sem depender de borda em tudo.
- **Armadilha:** um `padding` genérico de botão sobrescrevendo o tamanho do botão só com ícone. Confira a caixa final do `.btn-icon` com `getBoundingClientRect`.
- Botões dentro de formulários: `type="button"` exceto o submit.

## 11. Ícones e imagens

- **Armadilha:** ícone em linha flex ao lado de texto longo encolhe. `flex: none` (ou `flex-shrink: 0`) no ícone.
- Ícones com tamanho em `em`/`rem` alinhado à altura da linha; ícone decorativo com `aria-hidden="true"`.
- Imagens com `width` e `height` (sem layout shift), `loading="lazy"` abaixo da dobra, `object-fit` onde a proporção varia, `alt` real ou `alt=""` se decorativa.
- Imagens de terceiros (og:image, avatares) com fallback quando falham.

## 12. Tipografia

- Tamanhos em `rem` (respeita o zoom de texto do usuário), `line-height` sem unidade.
- Uma escala curta (o projeto define quantos tamanhos e pesos). Textos pequenos ≥ 0,75 rem e ainda com contraste de texto normal.
- `text-wrap: balance` em títulos, `text-wrap: pretty` em parágrafos.
- **Armadilha iOS:** input com fonte < 16 px faz o Safari dar zoom no foco. Inputs a 1 rem (16 px) no celular, sem bloquear o zoom da página.
- Reticências "…" e aspas curvas no texto da UI; `font-variant-numeric: tabular-nums` em números que mudam.

## 13. Cores e contraste

- Rode a auditoria de contraste (`references/verification.md`) nos dois temas, em cada tela.
- Texto comum com 4,5:1 e texto grande com 3:1. Indicadores necessários para identificar controles ativos, seus estados e gráficos essenciais com 3:1 contra a cor adjacente.
- Texto apagado feito com opacidade: a mesma opacidade efetiva nos dois temas, e conferida *misturada* sobre cada fundo em que aparece (superfície, superfície elevada, linha em hover).
- Paleta enxuta: cores fora dos tokens (um `#333` solto, um cinza "quase igual") viram tokens existentes.
- Tema escuro: poucos tons neutros (por exemplo fundo, superfície, linha). Tons demais criam degraus que parecem erro.
- Declare os pares com `light-dark()` uma vez, não regras duplicadas por tema.
- Nunca transmitir significado só pela cor.

## 14. Sombras e elevação

- Dois níveis normalmente bastam: **baixo** para o que está sobre o plano (cards, nós do canvas) e **alto** para o que flutua sobre tudo (menus, popovers, dialogs, toasts).
- Sombras em camadas (uma curta e nítida, uma longa e difusa) parecem mais reais que uma só.
- No tema escuro sombra quase não aparece: overlays ganham uma borda de 1 px (`0 0 0 1px <linha>` na própria sombra ou `outline`).
- Hover não "levanta" cards com sombra maior se o projeto não anima e não quer ruído.

## 15. Espaçamento e alinhamento

- Se estiver disponível, use `nelcota-gridlines` para medir bordas ópticas e vãos. Use `nelcota-design-system-audit` para rastrear tokens e variantes no código.

- Uma borda de alinhamento da página (`--page-inset`), usada por título, listas, tabelas e controles flutuantes (como os do canvas). Valor menor no celular.
- Meça com `getBoundingClientRect().left` de título, primeira coluna e controles: devem coincidir.
- Raios concêntricos: raio interno = raio externo − padding.
- Valores fora da grade só para alinhamento óptico (ícone com padding interno, por exemplo), com comentário explicando.
- Ritmo vertical: o mesmo espaço entre título e conteúdo em todas as telas.
- **Armadilha:** coluna de grid `1fr` é `minmax(auto, 1fr)` e não encolhe abaixo do conteúdo mínimo. Um input tem largura intrínseca de ~20 caracteres, então a 320 px a coluna passa da tela. Use `minmax(0, 1fr)` em colunas que contêm formulários.

## 16. Animações e transições

- Se o projeto proíbe animação: remova `transition`, `animation`, `scroll-behavior: smooth` e efeitos de bibliotecas (ou configure a lib para não animar).
- Se o projeto permite: cada movimento tem propósito, é curto, interrompível, e `prefers-reduced-motion: reduce` desliga o que não é essencial.
- Nunca animar propriedades de layout (`width`, `height`, `top`); só `transform` e `opacity`.

## 17. Cursores e scroll

- Quando o pedido focar no cursor, use `nelcota-cursor-audit` para verificar cada área acionável e as mudanças durante gestos.

- Cursor por intenção: `pointer` em links e botões (ou `default` em botões, se for a convenção do projeto, mas consistente), `text` em campos, `default` em desabilitados, `grab`/`grabbing` em superfícies arrastáveis, `move` ao arrastar um objeto, `crosshair` ao ligar pontos.
- Durante um gesto, o cursor do gesto vale para toda a superfície: marque o container (`data-gesture="pan"`) e faça os filhos herdarem (`[data-gesture] * { cursor: inherit }`), senão o cursor pisca ao passar sobre elementos.
- **Armadilha:** `scroll-padding-top` no `html` não faz nada se quem rola é um container interno. Coloque no elemento que rola, com o valor do header fixo dele.
- `scrollbar-gutter: stable` no container que rola, para o layout não pular quando a barra aparece.
- Scrollers horizontais (abas, carrosséis, tabelas largas): `overscroll-behavior-x: contain`, para não disparar o voltar do navegador.
- Teste: Tab até o último item de uma lista longa com header fixo. O foco precisa ficar visível, não escondido sob o header.

## 18. Gestos de canvas

Para editores com pan e zoom (fluxos, diagramas, mapas):

- Roda do mouse ou dois dedos no trackpad: **pan** (move a vista). Shift + roda: pan horizontal (alguns navegadores reportam em `deltaY`).
- Pinça do trackpad chega como `wheel` com `ctrlKey: true`: **zoom** em torno do ponteiro. Ctrl/Cmd + roda: zoom também.
- Limite o delta de zoom por evento (um "clique" da roda reporta ~100 px), para Ctrl + roda dar um passo parecido com o botão de zoom.
- Converta `deltaMode` de linhas e páginas para pixels.
- Listener com `{ passive: false }` e `preventDefault()`, senão a página rola ou o navegador dá zoom na página.
- Arrastar o fundo também faz pan, e tudo que se faz arrastando tem alternativa por clique ou teclado (botões de zoom, setas).
- Separe a parte pura (evento → ação → nova vista) num módulo testável e teste: pan, pinça para dentro e para fora, Cmd, limite do delta, Shift, `deltaMode`, entradas inválidas.
- Diga na ajuda do canvas como navegar ("Role ou arraste o fundo para navegar. Para zoom, use a pinça ou Ctrl e a roda.").
- Não verificável sem hardware: trackpad real e a pinça do Safari (que usa `gesturestart`/`gesturechange`). Diga isso no relato.
