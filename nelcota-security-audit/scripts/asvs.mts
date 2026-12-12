import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export type Level = 1 | 2 | 3;

// Pin the derived ID and level index independently of the record being reviewed.
// Source, transformation and attribution are documented in references/asvs.md.
const indexDigest = "6dfe392e04e7067d876a9001e69abbadf03f7abc74654ae7862dfbf4957489fb";

export function asvsProfile(level: Level) {
  if (level !== 1 && level !== 2 && level !== 3)
    throw new RangeError("Expected ASVS level 1, 2 or 3.");
  const index = readFileSync(new URL("../references/asvs-5.0.0.csv", import.meta.url), "utf8")
    .replaceAll("\r\n", "\n")
    .trimEnd();
  if (createHash("sha256").update(index).digest("hex") !== indexDigest) {
    throw new Error("The ASVS requirement index is incomplete or has changed.");
  }

  const ids: string[] = [];
  for (const line of index.split("\n").slice(1)) {
    const [id, minimumLevel] = line.split(",");
    if (id && Number(minimumLevel) <= level) ids.push(id);
  }
  return { name: `ASVS-5.0.0-L${level}`, ids };
}
