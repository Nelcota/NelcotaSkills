# Verificação no navegador

Scripts para colar no console do navegador (ou rodar pela ferramenta de JavaScript do agente). Todos só leem a página; nenhum altera o app.

## Sumário
1. Preparar o ambiente
2. Auditoria de contraste de texto
3. Contraste de um par de cores
4. Estilos calculados de um estado
5. Alinhamento
6. Foco sob header fixo
7. Eventos sintéticos (gestos)
8. Testar CSS sem reiniciar o app

---

## 1. Preparar o ambiente

- **Temas:** alterne pelo seletor do app ou force com `document.documentElement.style.colorScheme = "dark"` (funciona quando o CSS usa `light-dark()`).
- **Celular:** viewport de 375×812 e de 320 px de largura. Recarregue depois de mudar, para que media queries e detecção de toque rodem de novo.
- **Forced colors:** no Chrome, DevTools → Rendering → "Emulate CSS media feature forced-colors: active".
- **Movimento reduzido:** Rendering → `prefers-reduced-motion: reduce`.
- **Teclado:** percorra a tela só com Tab, Shift+Tab, Enter, Espaço, Esc e setas.

## 2. Auditoria de contraste de texto

Percorre todos os nós de texto visíveis, mistura as camadas de fundo semitransparentes e devolve os que ficam abaixo de 4,5:1 (3:1 para texto grande). Ignora textos sobre imagem de fundo.

```js
(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    // The canvas resolves any CSS color (oklch, color-mix, light-dark already computed) to sRGB.
    const toRgba = (color) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = "#000";
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
    };
    const blend = (top, bottom) =>
        [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
    const luminance = ([r, g, b]) => {
        const channel = (value) => {
            const v = value / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const ratio = (a, b) => {
        const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
    };
    const backgroundOf = (element) => {
        const layers = [];
        for (let current = element; current !== null; current = current.parentElement) {
            const style = getComputedStyle(current);
            if (style.backgroundImage.includes("url")) {
                return null;
            }
            const color = toRgba(style.backgroundColor);
            if (color[3] > 0) {
                layers.push(color);
            }
            if (color[3] === 1) {
                break;
            }
        }
        let result = toRgba(getComputedStyle(document.documentElement).backgroundColor);
        if (result[3] === 0) {
            result = [255, 255, 255, 1];
        }
        for (const layer of layers.reverse()) {
            result = blend(layer, result);
        }
        return result;
    };
    const failures = {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const element = node.parentElement;
        const text = node.textContent.trim();
        if (text.length === 0 || element.closest("[hidden], .visually-hidden, .sr-only") !== null) {
            continue;
        }
        if (element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) === false) {
            continue;
        }
        const style = getComputedStyle(element);
        const background = backgroundOf(element);
        if (background === null) {
            continue;
        }
        const foreground = blend(toRgba(style.color), background);
        const value = ratio(foreground, background);
        const size = parseFloat(style.fontSize);
        const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        if (value < (isLarge ? 3 : 4.5)) {
            const key = `${element.tagName.toLowerCase()}.${String(element.className).split(" ")[0]}`;
            failures[key] = [Math.round(value * 100) / 100, text.slice(0, 24), style.color];
        }
    }
    return [getComputedStyle(document.documentElement).colorScheme, failures];
})();
```

Limitações: não vê o estado de hover nem de foco (force o estado no DevTools antes de rodar), não lê texto sobre gradiente ou imagem, e não mede elementos não textuais. Para bordas, ícones e anéis de foco, use o script seguinte.

## 3. Contraste de um par de cores

Para bordas de campo, ícones, anéis de foco e estados (meta 3:1). Cole antes no console as declarações de `canvas`, `context`, `toRgba`, `blend`, `luminance` e `ratio` do script anterior, fora da função:

```js
const field = document.querySelector("input");
const border = toRgba(getComputedStyle(field).borderTopColor);
const page = toRgba(getComputedStyle(field.parentElement).backgroundColor);
ratio(blend(border, page), page);
```

## 4. Estilos calculados de um estado

Leia o que o navegador aplicou de fato, em vez de confiar no CSS escrito:

```js
const props = ["cursor", "outline", "outlineOffset", "boxShadow", "opacity", "borderColor", "backgroundColor"];
const pick = (element) => Object.fromEntries(props.map((p) => [p, getComputedStyle(element)[p]]));
[...document.querySelectorAll('button[aria-disabled="true"], button:disabled, [aria-busy="true"]')]
    .map((element) => [element.textContent.trim().slice(0, 20), pick(element)]);
```

Para hover, foco e pressionado, use "Force element state" no DevTools e rode de novo. Para conferir que um seletor casa onde não devia (como `select:read-only`, que casa sempre):

```js
document.querySelectorAll("select:read-only").length; // > 0 means every select matches
```

## 5. Alinhamento

Compare a borda esquerda de elementos que deveriam se alinhar:

```js
["h1", ".toolbar", "table th:first-child", ".canvas-controls"]
    .map((selector) => [selector, document.querySelector(selector)?.getBoundingClientRect().left]);
```

E o tamanho real de botões com ícone (alvos ≥ 24×24 px):

```js
[...document.querySelectorAll("button")]
    .map((button) => [button.getAttribute("aria-label") ?? button.textContent.trim(), button.getBoundingClientRect()])
    .filter(([, rect]) => rect.width < 24 || rect.height < 24);
```

## 6. Foco sob header fixo

Descubra quem rola de verdade antes de mexer em `scroll-padding`:

```js
[...document.querySelectorAll("*")].filter((element) => {
    const style = getComputedStyle(element);
    return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
});
```

Depois foque um item no fim da lista e compare com a altura do header:

```js
const item = document.querySelectorAll("a, button")[40];
item.focus();
[item.getBoundingClientRect().top, document.querySelector("header").getBoundingClientRect().bottom];
```

## 7. Eventos sintéticos (gestos)

Pan e zoom de canvas sem trackpad. Um evento com `ctrlKey: true` simula a pinça:

```js
const canvas = document.querySelector(".canvas");
const rect = canvas.getBoundingClientRect();
const at = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, bubbles: true, cancelable: true };
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaX: 0, deltaY: 40 }));               // two-finger scroll: pan
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: -10, ctrlKey: true }));          // pinch out: zoom in
canvas.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: 50, shiftKey: true }));          // shift + wheel: horizontal pan
```

Leia o `transform` da camada do canvas antes e depois. Para cursores durante o arrasto, dispare `pointerdown` e `pointermove` e leia `getComputedStyle(canvas).cursor` e o de um filho.

Eventos sintéticos não substituem o hardware: a pinça do Safari usa `gesturechange`, e a inércia do trackpad não se reproduz. Relate o que não foi testado em aparelho real.

## 8. Testar CSS sem reiniciar o app

Quando o app roda num container que sincroniza arquivos (e sobrescreve cópias de teste), injete a regra na página para validar antes de editar o arquivo:

```js
const style = document.createElement("style");
style.textContent = `:root { --line: light-dark(#8d8b85, #6b6a65); }`;
document.head.append(style);
```

Rode as medições, ajuste o valor e só então leve a regra para o CSS do projeto. Remova o `<style>` (ou recarregue) antes de verificar a versão final.
