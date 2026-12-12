import type { Page } from "playwright";

export type FocusEvidence = {
  identity: number;
  tag: string;
  id: string | null;
  label: string;
  focusVisible: boolean;
  outline: string;
  boxShadow: string;
};

type FocusTarget = { selector: string; identity?: number };

export type FocusCandidate = Pick<FocusEvidence, "identity" | "tag" | "id" | "label"> & {
  tabIndex: number | null;
  kind: "frame" | "programmatic-candidate" | "sequential-candidate";
};

export function createFocusProbe(page: Page, modalSelector: string) {
  // Keep DOM identities and focus events in the page for the duration of this audit.
  return page.evaluateHandle((modalSelector) => {
    const identities = new WeakMap<Element, number>();
    let nextIdentity = 0;
    let events: { element: Element; insideModal: boolean; time: number }[] = [];
    let recording = false;

    function identity(element: Element) {
      let id = identities.get(element);
      if (id === undefined) {
        id = ++nextIdentity;
        identities.set(element, id);
      }
      return id;
    }

    function roots() {
      const all: (Document | ShadowRoot)[] = [document];
      for (const root of all) {
        for (const element of root.querySelectorAll("*")) {
          if (element.shadowRoot) all.push(element.shadowRoot);
        }
      }
      return all;
    }

    function resolve(selector: string, searchRoots = roots()) {
      return searchRoots.flatMap((root) => [...root.querySelectorAll(selector)]);
    }

    function parent(element: Element) {
      const root = element.getRootNode();
      return (
        element.assignedSlot ??
        element.parentElement ??
        (root instanceof ShadowRoot ? root.host : null)
      );
    }

    function contains(modal: Element | undefined, focused: Element) {
      for (let ancestor: Element | null = focused; modal && ancestor; ancestor = parent(ancestor)) {
        if (ancestor === modal) return true;
      }
      return false;
    }

    function active() {
      let focused = document.activeElement;
      while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
      return focused;
    }

    function evidence(element: Element): FocusEvidence {
      const labels =
        element instanceof HTMLInputElement ? element.labels?.[0]?.textContent : undefined;
      const style = getComputedStyle(element);

      return {
        identity: identity(element),
        tag: element.localName,
        id: element.id || null,
        label: (
          element.getAttribute("aria-label") ||
          element.getAttribute("title") ||
          labels ||
          element.textContent ||
          ""
        )
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 100),
        focusVisible: element.matches(":focus-visible"),
        outline: style.outline,
        boxShadow: style.boxShadow,
      };
    }

    function onFocus(event: FocusEvent) {
      const focused = event.composedPath()[0];
      if (!recording || !(focused instanceof Element)) return;
      const [modal] = resolve(modalSelector);
      events.push({
        element: focused,
        insideModal: contains(modal, focused),
        time: performance.now(),
      });
    }

    // The window capture listener sees focus before any listener on the document or the elements.
    window.addEventListener("focusin", onFocus, true);

    function children(container: Element | ShadowRoot) {
      const assigned = container instanceof HTMLSlotElement ? container.assignedNodes() : [];
      return assigned.length
        ? assigned.filter((node): node is Element => node instanceof Element)
        : [
            ...(container instanceof Element && container.shadowRoot
              ? container.shadowRoot.children
              : container.children),
          ];
    }

    // An element with display: contents has no box of its own, such as a custom element host around a dialog.
    function visible(element: Element): boolean {
      if (getComputedStyle(element).display === "contents") return children(element).some(visible);
      return (
        element.checkVisibility({ visibilityProperty: true }) && element.getClientRects().length > 0
      );
    }

    const candidateSelector =
      'a[href],area[href],button,input:not([type="hidden"]),select,textarea,summary,' +
      'iframe,frame,[tabindex],[contenteditable]:not([contenteditable="false"]),audio[controls],video[controls]';

    // Chromium makes a scroll container keyboard-focusable.
    function scrollContainer(element: Element) {
      const { overflowX, overflowY } = getComputedStyle(element);
      const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
      return (
        (scrolls(overflowX) && element.scrollWidth > element.clientWidth) ||
        (scrolls(overflowY) && element.scrollHeight > element.clientHeight)
      );
    }

    function holdsFocusable(element: Element): boolean {
      if (element.hasAttribute("inert")) return false;
      if (
        element.checkVisibility({ visibilityProperty: true }) &&
        ((element.matches(candidateSelector) && !element.matches(":disabled")) ||
          scrollContainer(element))
      ) {
        return true;
      }
      return children(element).some(holdsFocusable);
    }

    // An inert or unrendered subtree, or one with nothing focusable, such as a backdrop, cannot receive focus.
    // Without a box of its own, an element can still hold focusable children, so display: contents is checked
    // through them.
    function excludesFocus(element: Element): boolean {
      if (element.hasAttribute("inert")) return true;
      if (getComputedStyle(element).display === "contents")
        return children(element).every(excludesFocus);
      return !element.checkVisibility() || !holdsFocusable(element);
    }

    // Like a native modal dialog, a modal that makes everything beside its composed ancestor chain inert
    // leaves the browser UI as the only other place focus can go.
    function isolatedByInert(modal: Element) {
      for (
        let node = modal, ancestor = parent(modal);
        ancestor;
        node = ancestor, ancestor = parent(ancestor)
      ) {
        if (!children(ancestor).every((sibling) => sibling === node || excludesFocus(sibling)))
          return false;
      }
      return true;
    }

    // A focus guard, such as a MUI FocusTrap or react-focus-lock sentinel, has no content and no visible area.
    function focusGuard(element: Element) {
      const { width, height } = element.getBoundingClientRect();
      return (
        !element.childElementCount &&
        !element.shadowRoot &&
        !element.textContent?.trim() &&
        !element.matches(
          "input,select,textarea,iframe,frame,[aria-label],[aria-labelledby],[title]",
        ) &&
        width * height <= 1
      );
    }

    function inspect(target?: FocusTarget) {
      const searchRoots = roots();
      const matches = resolve(modalSelector, searchRoots);
      const modal = matches.length === 1 ? matches[0] : undefined;
      const focused = active();
      const documentFocused = document.hasFocus();

      const targets = target && resolve(target.selector, searchRoots);
      const selected = targets?.length === 1 && targets[0];
      const pinnedMatch =
        focused && target?.identity !== undefined && identity(focused) === target.identity;
      const selectedMatch = selected && selected === focused;

      const nativeModal = modal?.matches("dialog:modal") ?? false;
      // A native modal dialog around or inside the audited element meets the browser UI at its edge.
      const nativeModalEdge = Boolean(
        modal &&
        resolve("dialog:modal", searchRoots).some(
          (dialog) => contains(dialog, modal) || contains(modal, dialog),
        ),
      );
      const modalVisible = Boolean(modal && visible(modal));

      return {
        actual: focused ? evidence(focused) : null,
        matchesExpected: Boolean(
          documentFocused && (target?.identity === undefined ? selectedMatch : pinnedMatch),
        ),
        targetReplaced: Boolean(target?.identity !== undefined && selectedMatch && !pinnedMatch),
        targetMatches: targets?.length ?? 0,

        insideModal: Boolean(documentFocused && focused && contains(modal, focused)),
        frameFocused: focused instanceof HTMLIFrameElement || focused?.localName === "frame",
        browserBoundary:
          !documentFocused && (focused === document.body || focused === document.documentElement),
        documentFocused,

        modalMatches: matches.length,
        modalVisible,
        nativeDialog: modal instanceof HTMLDialogElement,
        nativeDialogOpen: modal instanceof HTMLDialogElement && modal.open,
        nativeModal,
        nativeModalEdge,
        inertIsolated: Boolean(modal && !nativeModalEdge && isolatedByInert(modal)),
      };
    }

    function scan(selectors: string[]) {
      const searchRoots = roots();
      const [modal] = resolve(modalSelector, searchRoots);
      const targets = selectors.map((selector) => {
        const matches = resolve(selector, searchRoots);
        const element = matches.length === 1 ? matches[0] : undefined;
        return {
          selector,
          matches: matches.length,
          identity: element ? identity(element) : null,
          insideModal: Boolean(element && contains(modal, element)),
        };
      });
      const candidates: FocusCandidate[] = [];

      function visit(container: Element | ShadowRoot) {
        for (const element of children(container)) {
          if (element.hasAttribute("inert")) continue;
          const frame = element.matches("iframe,frame");
          if (
            element.matches(candidateSelector) &&
            !element.matches(":disabled") &&
            element.checkVisibility({ visibilityProperty: true })
          ) {
            const tabIndex =
              element instanceof HTMLElement || element instanceof SVGElement
                ? element.tabIndex
                : null;
            const { tag, id, label } = evidence(element);
            candidates.push({
              identity: identity(element),
              tag,
              id,
              label,
              tabIndex,
              kind: frame
                ? "frame"
                : typeof tabIndex === "number" && tabIndex < 0
                  ? "programmatic-candidate"
                  : "sequential-candidate",
            });
          }
          if (!frame) visit(element);
        }
      }

      if (modal) visit(modal);
      return { targets, candidates };
    }

    async function sampleUntil<T>(
      read: () => T,
      finished: (sample: T) => boolean,
      timeout: number,
    ): Promise<T> {
      const deadline = performance.now() + timeout;
      let sample = read();
      while (!finished(sample) && performance.now() < deadline) {
        await new Promise<void>((done) => setTimeout(done, 10));
        sample = read();
      }
      return sample;
    }

    return {
      inspect,
      scan,
      startRecording() {
        events = [];
        recording = true;
      },
      dispose() {
        window.removeEventListener("focusin", onFocus, true);
      },
      waitForTarget(selector: string, timeout: number) {
        return sampleUntil(
          () => inspect({ selector }),
          (state) => state.targetMatches === 1,
          timeout,
        );
      },
      waitForModal(open: boolean, timeout: number) {
        return sampleUntil(
          () => inspect(),
          (state) =>
            open
              ? state.modalVisible && (!state.nativeDialog || state.nativeModal)
              : state.modalMatches < 2 && !state.modalVisible && !state.nativeDialogOpen,
          timeout,
        );
      },
      // The application can move focus again after it first lands, for example after an opening animation.
      async waitForInitial(selector: string, timeout: number, stableMs: number) {
        const landed = await sampleUntil(
          () => inspect({ selector }),
          (state) => state.frameFocused || (state.matchesExpected && state.insideModal),
          timeout,
        );
        if (
          !landed.actual ||
          !landed.matchesExpected ||
          !landed.insideModal ||
          landed.frameFocused
        ) {
          return { ...landed, landed: false, moved: null, movedInsideModal: false, stable: false };
        }
        const target = { selector, identity: landed.actual.identity };
        events = [];
        recording = true;
        const stableFrom = performance.now();
        function read() {
          const state = inspect(target);
          const moved = events.find(({ element }) => identity(element) !== target.identity);
          return {
            ...state,
            landed: true,
            moved: moved ? evidence(moved.element) : null,
            movedInsideModal: moved?.insideModal ?? false,
            stable:
              state.matchesExpected &&
              state.insideModal &&
              !state.frameFocused &&
              !moved &&
              performance.now() - stableFrom >= stableMs,
          };
        }
        // The extra time lets the last sample fall after the end of the window.
        const result = await sampleUntil(
          read,
          (state) => state.stable || !state.matchesExpected || Boolean(state.moved),
          stableMs + 50,
        );
        recording = false;
        return result;
      },
      async waitForTab(target: FocusTarget, timeout: number) {
        // A guard counts only as the first focus outside the modal during the key press, with nothing else but
        // the expected stop. A trap that redirects from its own focusin listener can report the stop first.
        function pendingGuard() {
          const guard = events.find(({ insideModal }) => !insideModal);
          return guard &&
            focusGuard(guard.element) &&
            target.identity !== undefined &&
            events.every((event) => event === guard || identity(event.element) === target.identity)
            ? guard
            : undefined;
        }
        function read() {
          const state = inspect(target);
          const guard = pendingGuard();
          const escaped = events.find((event) => !event.insideModal && event !== guard);
          const frame = events.find(({ element }) => element.matches("iframe,frame"));
          return {
            ...state,
            escaped: escaped ? evidence(escaped.element) : null,
            focusGuard:
              guard && state.matchesExpected && state.insideModal ? evidence(guard.element) : null,
            frameFocused: state.frameFocused || Boolean(frame),
          };
        }
        const result = await sampleUntil(
          read,
          (state) =>
            Boolean(
              state.escaped ||
              state.frameFocused ||
              state.browserBoundary ||
              state.targetReplaced ||
              !state.modalVisible ||
              state.matchesExpected,
            ),
          timeout,
        );
        // A guard that keeps focus, or sends it elsewhere, is focus outside the modal.
        const guard = pendingGuard();
        if (guard && !result.focusGuard && !result.escaped)
          result.escaped = evidence(guard.element);
        recording = false;
        return result;
      },
      async waitForReturn(target: FocusTarget, timeout: number, stableMs: number) {
        const expected = (element: Element) =>
          target.identity === undefined
            ? element.matches(target.selector)
            : identity(element) === target.identity;
        const landed = await sampleUntil(
          () => inspect(target),
          (state) =>
            state.frameFocused ||
            state.targetReplaced ||
            (state.matchesExpected && !state.insideModal),
          timeout,
        );
        const first = events.find(({ element, insideModal }) => !insideModal && expected(element));
        const stableFrom = first?.time ?? performance.now();
        function read() {
          const state = inspect(target);
          const moved = events.find(
            ({ element, time }) => time >= stableFrom && !expected(element),
          );
          return {
            ...state,
            moved: moved ? evidence(moved.element) : null,
            stable:
              state.matchesExpected &&
              !state.insideModal &&
              !state.frameFocused &&
              !state.modalVisible &&
              !moved &&
              performance.now() - stableFrom >= stableMs,
          };
        }
        const result =
          landed.matchesExpected && !landed.frameFocused
            ? await sampleUntil(
                read,
                (state) => state.stable || !state.matchesExpected || Boolean(state.moved),
                stableMs,
              )
            : read();
        recording = false;
        return result;
      },
    };
  }, modalSelector);
}
