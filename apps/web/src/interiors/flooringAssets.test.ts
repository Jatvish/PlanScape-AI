import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { FLOOR_FINISH_DESIGNS } from "./floorCatalogue";
it("ships licensed, locked texture channels for every catalogue material", () => {
  const root = new URL("../../public/assets/flooring/", import.meta.url);
  const lock = JSON.parse(
    readFileSync(new URL("asset-lock.json", root), "utf8"),
  ) as {
    assets: {
      id: string;
      license: string;
      files: { path: string; sha256: string; bytes: number }[];
    }[];
  };
  for (const id of new Set(
    FLOOR_FINISH_DESIGNS.map((d) => d.texture).filter(Boolean),
  ))
    expect(lock.assets.find((a) => a.id === id)).toBeDefined();
  let size = 0;
  for (const a of lock.assets) {
    expect(a.license).toBe("CC0-1.0");
    expect(a.files).toHaveLength(3);
    for (const f of a.files) {
      const bytes = readFileSync(fileURLToPath(new URL(f.path, root)));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(f.sha256);
      expect(bytes.length).toBe(f.bytes);
      size += f.bytes;
    }
  }
  expect(size).toBeLessThan(90 * 1024 * 1024);
});
