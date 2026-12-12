import type { Page } from "playwright";
import { requestsFor } from "./checks.mts";
import type { ColorProbe, Item, SampleRequest } from "./probe.mts";

async function capture(page: Page, probe: ColorProbe, iconIds: number[]) {
  await probe.evaluate((probe, ids) => probe.setHidden(true, ids), iconIds);
  try {
    const png = await page.screenshot({ animations: "disabled", caret: "hide" });
    await probe.evaluate((probe, data) => probe.loadBackground(data), png.toString("base64"));
  } finally {
    await probe.evaluate((probe) => probe.setHidden(false, []));
  }
}

/**
 * Samples the background of each item with all text hidden. Icons are hidden only in a second capture,
 * for their own samples, so text, fields, and focus indicators over an icon are measured against it.
 */
export async function backgrounds(
  page: Page,
  probe: ColorProbe,
  items: Item[],
  extra: SampleRequest[] = [],
) {
  const icons = items.filter((item) => item.kind === "icon");
  await capture(page, probe, []);
  const bins = await probe.evaluate(
    (probe, requests) => probe.sample(requests),
    [...items.filter((item) => item.kind !== "icon").flatMap(requestsFor), ...extra],
  );
  if (icons.length) {
    await capture(
      page,
      probe,
      icons.map(({ id }) => id),
    );
    Object.assign(
      bins,
      await probe.evaluate((probe, requests) => probe.sample(requests), icons.flatMap(requestsFor)),
    );
  }
  return bins;
}
