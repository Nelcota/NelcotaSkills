---
name: nelcota-cursor-audit
description: Audita onde o cursor do mouse deve mudar em uma interface web. Use quando o usuário pedir para revisar cursores, áreas que parecem clicáveis, ponteiros inconsistentes em links e botões ou feedback de arrastar, mover e redimensionar.
---

# Nelcota Cursor Audit

Identifique a interação disponível no ponto onde o mouse está. Compare o cursor, a área que responde e a ação que realmente acontece. Use a tela ou o fluxo pedido, incluindo os estados em que a ação muda.

## Escolha o cursor pela interação

| Área ou estado | Cursor esperado |
|---|---|
| Link que navega | Preserve o ponteiro de link. |
| Botão ou área que dispara uma ação | Siga a convenção do projeto para botões acionáveis. Se apenas uma parte de um card ou linha responde ao clique, restrinja a indicação a essa área. |
| Campo de texto ou texto selecionável | Preserve o cursor de texto quando o navegador o exibe. |
| Superfície ou alça de arrasto | `grab` quando puder agarrar, `grabbing` enquanto o gesto estiver ativo. Use `move` quando a ação comunicada for mover um objeto. |
| Alça de redimensionamento | Indique o eixo e a direção, como `col-resize` na borda de uma coluna ou `ns-resize` em uma divisão verticalmente ajustável. |
| Controle indisponível | Remova a indicação de ação. Use `not-allowed` se o projeto o adotar para explicar uma ação temporariamente indisponível. |
| Conteúdo estático | Preserve o cursor nativo do conteúdo. |

Em áreas de edição, considere o modo ativo. Por exemplo, o mesmo canvas pode usar `crosshair` no modo de desenho e `grab` no modo de navegação. [Referência de valores de `cursor` na MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/cursor)

## Verifique no navegador

1. Passe o mouse sobre o controle, seu rótulo, seu ícone e as bordas da área acionável. Verifique ao redor, onde a ação deixa de responder. Em listas, cards e menus, inclua ações aninhadas e sobreposições.
2. Inspecione o elemento sob o ponto, o valor computado de `cursor` e a regra vencedora na aba de estilos. Se o cursor mudar entre áreas do mesmo controle, confira a herança, os filhos, os pseudo-elementos e a sobreposição de outras camadas.
3. Para arrastar ou redimensionar, reproduza a sequência com o mouse. Confira o cursor antes, durante e depois, inclusive ao cruzar elementos filhos e ao cancelar o gesto. Em arrasto nativo, observe também o feedback que o navegador ou sistema exibe durante a operação.

A sondagem abaixo usa coordenadas da viewport. Substitua os valores pelo ponto que está sendo inspecionado.

```js
const target = document.elementFromPoint(240, 120);
if (target) console.log(target, getComputedStyle(target).cursor);
```

Confirme visualmente os casos em que o valor computado é `auto`, pois o navegador escolhe o desenho conforme o contexto. Ao propor um ajuste, prefira corrigir o componente responsável e manter os sinais de interação para teclado e toque.

Em cada achado, indique a tela e a área exata, o estado, o cursor observado, o esperado e a regra responsável. Se o pedido incluir correções, repita os mesmos movimentos depois de alterar o código.
