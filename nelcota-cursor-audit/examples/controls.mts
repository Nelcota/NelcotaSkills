import { readFileSync, writeFileSync } from "node:fs";

// This function runs in Chromium, so it must not close over Node-side values.
function installControls() {
  const handle = document.querySelector<HTMLButtonElement>("#handle");
  const details = document.querySelector("#details");
  const title = document.querySelector("#card-title");

  if (!handle || !details || !title) throw new Error("Cursor demo controls are missing");

  let start = 0;
  let offset = 0;

  const moveHandle = (x: number) => {
    offset = Math.max(0, Math.min(120, x));
    handle.style.translate = `${offset}px`;
  };

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    start = event.clientX - offset;
    handle.setPointerCapture(event.pointerId);
  });

  handle.addEventListener("pointermove", (event) => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    handle.dataset.dragging = "";
    moveHandle(event.clientX - start);
  });

  handle.addEventListener("lostpointercapture", () => {
    delete handle.dataset.dragging;
  });

  handle.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveHandle(offset + (event.key === "ArrowRight" ? 12 : -12));
  });

  details.addEventListener("click", () => {
    title.textContent = "Report details";
  });

  document.addEventListener(
    "pointerdown",
    () => {
      document.documentElement.dataset.mousePress = "";
    },
    true,
  );
  document.addEventListener(
    "click",
    () => {
      document.documentElement.dataset.mouseClick = "";
    },
    true,
  );
}

export function renderControls() {
  const template = readFileSync(new URL("./controls.html", import.meta.url), "utf8");
  return template.replace(
    "<!-- controls-script -->",
    () => `<script>(${installControls.toString()})();</script>`,
  );
}

if (import.meta.main) {
  const output = process.argv[2];

  if (!output) {
    console.error("usage: node controls.mts <output.html>");
    process.exit(2);
  }

  writeFileSync(output, renderControls());
}
