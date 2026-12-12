import type { GridlinesAudit, GridlinesOptions } from "./probe.mts";

export function liveGridlines(
  options: GridlinesOptions = {},
  onUpdate?: (audit: GridlinesAudit) => void,
) {
  window.__gridlinesStop?.();
  let frame = 0;
  let stopped = false;
  let roots: (Document | ShadowRoot)[] = [];
  const observer = new MutationObserver(schedule);
  function schedule() {
    if (!frame && !stopped) frame = requestAnimationFrame(update);
  }
  function disconnect() {
    observer.disconnect();
    for (const root of roots) root.removeEventListener("scroll", schedule, true);
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", schedule);
    document.fonts?.removeEventListener("loadingdone", schedule);
    document
      .querySelectorAll(":root > [data-nelcota-gridlines][data-gridline-layer]")
      .forEach((layer) => layer.remove());
    delete window.__gridlinesStop;
  }
  function update() {
    frame = 0;
    // Keep overlay creation and removal outside the observer to prevent a render loop.
    disconnect();
    try {
      const audit = window.__gridlinesAudit(options);
      roots = [document];
      for (const root of roots) {
        for (const el of root.querySelectorAll("*")) if (el.shadowRoot) roots.push(el.shadowRoot);
        root.addEventListener("scroll", schedule, true);
        observer.observe(root, {
          attributes: true,
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
      onUpdate?.(audit);
    } catch (error) {
      stop();
      throw error;
    }
  }
  window.addEventListener("resize", schedule);
  document.fonts?.addEventListener("loadingdone", schedule);
  window.__gridlinesStop = stop;
  update();
  return stop;
}
