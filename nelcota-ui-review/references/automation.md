# Automatizar com Playwright

Use estas checagens no Playwright quando o pedido incluir testes ou quando elas cobrirem uma regressão específica de contraste, foco ou layout. Adapte o conjunto de páginas e cenários à suíte do projeto.

## Sumário
1. O que o axe já cobre e o que não cobre
2. Estrutura
3. Módulos de checagem
4. A spec: cada página em cada modo
5. Screenshots
6. Armadilhas

---

## 1. O que o axe já cobre e o que não cobre

`@axe-core/playwright` com as tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` e `wcag22aa` já mede contraste de **texto**, nomes acessíveis, papéis, landmarks e tamanho de alvo (2.5.8). Ele **não** mede:

| Critério | Checagem própria |
|---|---|
| 1.4.11 contraste não textual (borda de campo) | `expectFieldBordersContrast` |
| 2.4.7 foco visível (AA) e 2.4.13 aparência do foco (AAA) | `expectVisibleFocus` como checagem parcial, complementada por inspeção visual |
| 2.4.11 foco não coberto por header fixo | `expectVisibleFocus` |
| 1.4.10 reflow a 320 px | `expectNoHorizontalScroll` |
| Zoom do iOS em campos < 16 px | `expectReadableInputText` |
| Mudança visual que nenhuma regra descreve | `toHaveScreenshot` |

E o axe roda só no modo que o navegador estiver. Rode cada página no claro, no escuro, em forced colors e a 320 px, com `test.use({ colorScheme })`, `test.use({ forcedColors: "active" })` e `test.use({ viewport })`.

## 2. Estrutura

```
e2e/
├── fixtures.ts                  # test estendido, falha em erro de console, axe
├── ui.spec.ts                   # cada página × cada modo
├── ui.spec.ts-snapshots/        # referências das screenshots (geradas pelo Playwright)
└── ui-checks/
    ├── contrast-ratio.ts        # razão WCAG com camadas semitransparentes
    ├── read-edge-colors.ts      # lê borda ou outline e os fundos atrás, no navegador
    ├── find-edge.ts             # sobe até 2 ancestrais procurando a borda/anel visível
    ├── expect-field-borders-contrast.ts
    ├── expect-visible-focus.ts
    ├── expect-no-horizontal-scroll.ts
    ├── expect-readable-input-text.ts
    └── expect-ui-checks.ts      # axe + bordas + foco, na ordem certa
```

## 3. Módulos de checagem

### Contraste com camadas

```ts
export type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

const OPAQUE_WHITE: Rgba = [255, 255, 255, 1];

// Layers run from the nearest background outward. A color with alpha only reads against what
// shows through it, so every layer is blended before the WCAG ratio is taken.
export function getContrastRatio(color: Rgba, layers: readonly Rgba[]): number {
    const background = layers
        .toReversed()
        .reduce((below, layer) => blend(layer, below), OPAQUE_WHITE);
    const foregroundLuminance = getRelativeLuminance(blend(color, background));
    const backgroundLuminance = getRelativeLuminance(background);
    const lighter = Math.max(foregroundLuminance, backgroundLuminance);
    const darker = Math.min(foregroundLuminance, backgroundLuminance);

    return (lighter + 0.05) / (darker + 0.05);
}

function blend(top: Rgba, bottom: Rgba): Rgba {
    const alpha = top[3];

    return [
        top[0] * alpha + bottom[0] * (1 - alpha),
        top[1] * alpha + bottom[1] * (1 - alpha),
        top[2] * alpha + bottom[2] * (1 - alpha),
        1,
    ];
}

function getRelativeLuminance(color: Rgba): number {
    return 0.2126 * toLinear(color[0]) + 0.7152 * toLinear(color[1]) + 0.0722 * toLinear(color[2]);
}

function toLinear(channel: number): number {
    const value = channel / 255;

    if (value <= 0.04045) {
        return value / 12.92;
    }

    return ((value + 0.055) / 1.055) ** 2.4;
}
```

### Ler a borda ou o anel no navegador

As cores passam por um canvas, que converte qualquer cor CSS (`oklch`, `color-mix`, `light-dark`) em sRGB como a tela mostra. A largura vem de `computedStyleMap()`, sem `parseFloat` de string.

```ts
import type { Locator } from "@playwright/test";

import type { Rgba } from "./contrast-ratio";

export type Edge = "border" | "outline";

export type EdgeColors = { widthPx: number; color: Rgba; layers: Rgba[] };

const EDGE_PROPERTIES = {
    border: { color: "border-bottom-color", width: "border-bottom-width" },
    outline: { color: "outline-color", width: "outline-width" },
} as const satisfies Record<Edge, { color: string; width: string }>;

export async function readEdgeColors(element: Locator, edge: Edge): Promise<EdgeColors> {
    return await element.evaluate((target, properties) => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const width = target.computedStyleMap().get(properties.width);
        const layers: [number, number, number, number][] = [];

        if (context === null) {
            throw new Error("Canvas 2D context is not available");
        }

        // An arrow, not a declaration: it must close over the context narrowed above.
        const toRgba = (cssColor: string): [number, number, number, number] => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = "transparent";
            context.fillStyle = cssColor;
            context.fillRect(0, 0, 1, 1);

            const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;

            return [red, green, blue, alpha / 255];
        };

        for (let current = target.parentElement; current !== null; current = current.parentElement) {
            const layer = toRgba(getComputedStyle(current).backgroundColor);

            layers.push(layer);

            if (layer[3] === 1) {
                break;
            }
        }

        let widthPx = 0;

        if (width instanceof CSSUnitValue) {
            widthPx = width.value;
        }

        const color = getComputedStyle(target).getPropertyValue(properties.color);

        return { widthPx, color: toRgba(color), layers };
    }, EDGE_PROPERTIES[edge]);
}
```

### Procurar a borda visível

```ts
import type { Locator } from "@playwright/test";

import { type Edge, type EdgeColors, readEdgeColors } from "./read-edge-colors";

// Some controls draw their border or focus ring on a wrapper (a search field with an icon, a
// combobox), so the search climbs a couple of ancestors. A transparent edge does not count: fields
// keep one for forced colors mode, where the system paints it.
const MAX_WRAPPER_DEPTH = 2;

export async function findEdge(element: Locator, edge: Edge): Promise<EdgeColors | null> {
    let box = element;

    for (let depth = 0; depth <= MAX_WRAPPER_DEPTH; depth += 1) {
        const colors = await readEdgeColors(box, edge);

        if (colors.widthPx > 0 && colors.color[3] > 0) {
            return colors;
        }

        box = box.locator("..");
    }

    return null;
}
```

### Bordas de campo (1.4.11)

```ts
import { expect, type Locator, type Page } from "@playwright/test";

import { getContrastRatio } from "./contrast-ratio";
import { findEdge } from "./find-edge";

// Read-only and disabled fields are not operable, so they are left out. `select:read-only`
// matches every select, so selects are filtered by :disabled only.
const MIN_NON_TEXT_CONTRAST = 3;
const FIELD_SELECTOR = [
    "input:not([type='hidden'], [type='checkbox'], [type='radio'], [type='range'], [type='file'], [readonly], :disabled)",
    "select:not(:disabled)",
    "textarea:not([readonly], :disabled)",
].join(", ");

export async function expectFieldBordersContrast(page: Page): Promise<void> {
    const fields = await page.locator(FIELD_SELECTOR).filter({ visible: true }).all();
    const failures: string[] = [];

    for (const field of fields) {
        const failure = await checkFieldBorder(field);

        if (failure !== null) {
            failures.push(failure);
        }
    }

    expect(failures).toEqual([]);
}

async function checkFieldBorder(field: Locator): Promise<string | null> {
    const name = (await field.getAttribute("name")) ?? "unnamed field";
    const edge = await findEdge(field, "border");

    if (edge === null) {
        return `${name}: no border`;
    }

    const ratio = getContrastRatio(edge.color, edge.layers);

    if (ratio >= MIN_NON_TEXT_CONTRAST) {
        return null;
    }

    return `${name}: border ${ratio.toFixed(2)}:1`;
}
```

### Foco visível e não coberto (2.4.7, 2.4.11, 2.4.13)

Percorre a página com Tab. Para detectar a volta ao início, marca cada elemento visitado com um atributo. Um elemento invisível (input de arquivo sob um botão estilizado, radio sob um card) deixa o anel para o pai.

```ts
import { expect, type Page } from "@playwright/test";

import { getContrastRatio } from "./contrast-ratio";
import { findEdge } from "./find-edge";

const MIN_RING_WIDTH_PX = 2;
const MIN_RING_CONTRAST = 3;
const MAX_TAB_STOPS = 40;
const VISITED_ATTRIBUTE = "data-focus-checked";
const HIDDEN_SIZE_PX = 1;

type FocusTarget = { name: string; isRepeat: boolean; isObscured: boolean; isHidden: boolean };

export async function expectVisibleFocus(page: Page): Promise<void> {
    const failures: string[] = [];

    for (let stop = 0; stop < MAX_TAB_STOPS; stop += 1) {
        await page.keyboard.press("Tab");

        const target = await readFocusTarget(page);

        if (target === null || target.isRepeat === true) {
            break;
        }

        failures.push(...(await checkFocusRing(page, target)));
    }

    expect(failures).toEqual([]);
}

async function readFocusTarget(page: Page): Promise<FocusTarget | null> {
    return await page.evaluate(
        ({ visitedAttribute, hiddenSizePx }) => {
            const element = document.activeElement;

            if (element === null || element === document.body) {
                return null;
            }

            const isRepeat = element.hasAttribute(visitedAttribute);
            const rect = element.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            const isObscured =
                hit !== null && element.contains(hit) === false && hit.contains(element) === false;
            const isHidden =
                element.checkVisibility({ opacityProperty: true }) === false ||
                (rect.width <= hiddenSizePx && rect.height <= hiddenSizePx);
            const text = element.getAttribute("aria-label") ?? element.textContent ?? "";

            element.setAttribute(visitedAttribute, "");

            return {
                name: `${element.tagName.toLowerCase()} "${text.trim().slice(0, 40)}"`,
                isRepeat,
                isObscured,
                isHidden,
            };
        },
        { visitedAttribute: VISITED_ATTRIBUTE, hiddenSizePx: HIDDEN_SIZE_PX },
    );
}

async function checkFocusRing(page: Page, target: FocusTarget): Promise<string[]> {
    const focused = page.locator(":focus");
    const failures: string[] = [];
    let ringOwner = focused;

    if (target.isHidden === true) {
        ringOwner = focused.locator("..");
    }

    const ring = await findEdge(ringOwner, "outline");

    if (target.isObscured === true) {
        failures.push(`${target.name}: covered by other content`);
    }

    if (ring === null || ring.widthPx < MIN_RING_WIDTH_PX) {
        failures.push(`${target.name}: no focus ring`);

        return failures;
    }

    const ratio = getContrastRatio(ring.color, ring.layers);

    if (ratio < MIN_RING_CONTRAST) {
        failures.push(`${target.name}: focus ring ${ratio.toFixed(2)}:1`);
    }

    return failures;
}
```

### Reflow a 320 px (1.4.10)

Tabelas e carrosséis podem rolar de lado; a página e os containers do `<h1>`, não.

```ts
import { expect, type Page } from "@playwright/test";

const TOLERANCE_PX = 1;

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
    const overflowing = await page.evaluate((tolerancePx) => {
        const heading: HTMLElement | null = document.querySelector("h1");
        const found: string[] = [];

        for (let current = heading; current !== null; current = current.parentElement) {
            if (current.scrollWidth > current.clientWidth + tolerancePx) {
                found.push(`${current.tagName.toLowerCase()}.${current.classList.item(0) ?? ""}`);
            }
        }

        return found;
    }, TOLERANCE_PX);

    expect(overflowing).toEqual([]);
}
```

### Texto de campo ≥ 16 px

```ts
import { expect, type Page } from "@playwright/test";

// iOS Safari zooms the page into any focused field whose text is under 16px.
const MIN_INPUT_FONT_SIZE_PX = 16;
const TEXT_FIELD_SELECTOR =
    "input:not([type='hidden'], [type='checkbox'], [type='radio'], [type='range'], [type='file']), select, textarea";

export async function expectReadableInputText(page: Page): Promise<void> {
    const smallFields = await page.locator(TEXT_FIELD_SELECTOR).evaluateAll((fields, minPx) => {
        const found: string[] = [];

        for (const field of fields) {
            const fontSize = field.computedStyleMap().get("font-size");

            if (fontSize instanceof CSSUnitValue && fontSize.value < minPx && field.checkVisibility()) {
                found.push(`${field.getAttribute("name") ?? field.id}: ${fontSize.value}px`);
            }
        }

        return found;
    }, MIN_INPUT_FONT_SIZE_PX);

    expect(smallFields).toEqual([]);
}
```

### Ordem

```ts
// axe first; focus last, because tabbing opens hints and scrolls the page.
export async function expectUiChecks(page: Page): Promise<void> {
    await expectNoAxeViolations(page);
    await expectFieldBordersContrast(page);
    await expectVisibleFocus(page);
}
```

## 4. A spec: cada página em cada modo

Uma lista de páginas, cada uma com o jeito de abrir (incluindo as que precisam de dados, como um editor com um item criado), e um laço por modo:

```ts
type UiPage = { name: string; isSignedIn: boolean; open: (page: Page) => Promise<void> };

const COLOR_SCHEMES = ["light", "dark"] as const;
const NARROW_VIEWPORT = { width: 320, height: 640 };

for (const colorScheme of COLOR_SCHEMES) {
    test.describe(`${colorScheme} scheme`, () => {
        test.use({ colorScheme });

        for (const uiPage of UI_PAGES) {
            test(`${uiPage.name} passes the UI checks`, async ({ page }) => {
                await visit(page, uiPage);
                await expectSameLook(page, `${uiPage.name}-${colorScheme}`);
                await expectUiChecks(page);
            });
        }
    });
}

test.describe("forced colors", () => {
    test.use({ forcedColors: "active" });
    // each page: expectSameLook + expectVisibleFocus
});

test.describe("narrow screen", () => {
    test.use({ viewport: NARROW_VIEWPORT });
    // each page: expectSameLook + expectNoHorizontalScroll + expectReadableInputText
});
```

- Cada teste cria o próprio usuário (cadastro pela API) quando a página exige sessão.
- A screenshot vem **antes** das checagens: o Tab deixa foco, dicas abertas e scroll na página.
- Páginas novas entram na lista `UI_PAGES`; o resto vem de graça.

## 5. Screenshots

```ts
async function expectSameLook(page: Page, name: string): Promise<void> {
    await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
        mask: [page.getByText(/@e2e\.example/), page.locator("input[readonly]")],
    });
}
```

- **Mascare o que muda a cada execução:** e-mails e nomes aleatórios, datas, contadores. `getByText` não pega o `value` de inputs; mascare os inputs também.
- **Tolerância pequena** no `playwright.config.ts`: `expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001 } }`. Fontes web (principalmente bold) variam alguns pixels de antialiasing entre execuções; uma mudança real (cor, borda, bloco deslocado) passa de 0,1% da página.
- **Referências por sistema:** o Playwright grava `nome-chromium-win32.png`, `-linux.png`… A fonte é desenhada diferente em cada SO. Gere e compare no mesmo ambiente (o container do CI ou a máquina de quem roda).
- Gerar ou atualizar: `playwright test --update-snapshots=all` depois de uma mudança visual **intencional**, e revise as imagens no diff antes do commit.
- Confirme a estabilidade rodando a suíte duas vezes seguidas sem mudança: as duas precisam passar.

## 6. Armadilhas

- **Outline transparente:** campos costumam ter `outline: 2px solid transparent` para o modo forced colors. Uma checagem ingênua lê esse anel (1:1) e falha. Ignore bordas e anéis com alpha 0 e siga para o wrapper.
- **Anel no wrapper:** `.field-box:has(:focus-visible)` desenha o anel fora do input. Suba até dois ancestrais.
- **Input invisível sob controle estilizado** (arquivo, radio em card): o anel do próprio input não aparece; leia a partir do pai.
- **`select:read-only` casa sempre.** Use `:disabled` para selects e `[readonly]` para inputs.
- **Grid `1fr` não encolhe abaixo do conteúdo mínimo.** Um input tem largura intrínseca (~20 caracteres), e uma coluna `1fr` (= `minmax(auto, 1fr)`) a 320 px fica mais larga que a tela. Use `minmax(0, 1fr)`. A checagem de reflow pegou isso numa tela de login.
- **Combobox abre por cima do dialog:** depois de digitar, escolha a opção (`getByRole("option")`) antes de clicar no próximo botão; a lista deixa o dialog `aria-hidden`.
- **`getByLabel` ambíguo:** um botão de "mostrar sugestões" ligado ao mesmo label casa junto. Prefira `getByRole("combobox", { name })`.
- **Docker no Windows:** ao terminar, o Playwright não derruba o container iniciado por `webServer`. Na rodada seguinte ele acusa "already used". Pare o serviço (`docker compose stop app`) entre execuções locais.
- **Build de produção exige env:** se o app recusa subir sem chaves de e-mail ou similares, passe valores de mentira no `webServer.env`, desde que nenhum teste dependa do serviço real.
