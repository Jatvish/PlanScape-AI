// Offline CC0 importer. License: https://docs.ambientcg.com/license/
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { unzipSync } from "three/addons/libs/fflate.module.js";
const root = fileURLToPath(
  new URL("../public/assets/flooring/", import.meta.url),
);
const ids = [
  "Wood049",
  "Wood048",
  "Marble012",
  "Marble021",
  "Marble006",
  "Travertine001",
  "Terrazzo001",
  "Concrete034",
];
const hash = (data) => createHash("sha256").update(data).digest("hex");
const old = JSON.parse(
  await readFile(path.join(root, "asset-lock.json"), "utf8").catch(
    () => '{"assets":[]}',
  ),
);
const assets = [];
for (const id of ids) {
  const saved = old.assets.find((a) => a.id === id);
  if (
    saved &&
    (
      await Promise.all(
        saved.files.map(
          async (f) =>
            hash(
              await readFile(path.join(root, f.path)).catch(() =>
                Buffer.alloc(0),
              ),
            ) === f.sha256,
        ),
      )
    ).every(Boolean)
  ) {
    assets.push(saved);
    continue;
  }
  const metadata = await (
    await fetch(
      `https://ambientcg.com/api/v2/full_json?id=${id}&include=downloadData`,
    )
  ).json();
  const asset = metadata.foundAssets[0];
  if (!asset || asset.assetId !== id)
    throw new Error(`No source material ${id}`);
  const download =
    asset.downloadFolders.default.downloadFiletypeCategories.zip.downloads.find(
      (d) => d.attribute === "2K-JPG",
    );
  if (!download) throw new Error(`Missing 2K-JPG ${id}`);
  const response = await fetch(download.downloadLink);
  if (!response.ok) throw new Error(`${id}: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer()),
    entries = unzipSync(archive),
    files = [];
  for (const [channel, suffix] of Object.entries({
    color: "Color",
    normal: "NormalGL",
    roughness: "Roughness",
  })) {
    const key = Object.keys(entries).find((k) => k.endsWith(`_${suffix}.jpg`));
    if (!key) throw new Error(`Missing ${suffix}: ${id}`);
    const bytes = Buffer.from(entries[key]),
      relative = `${id}/${channel}.jpg`;
    await mkdir(path.join(root, id), { recursive: true });
    await writeFile(path.join(root, relative), bytes);
    files.push({ path: relative, bytes: bytes.length, sha256: hash(bytes) });
  }
  assets.push({
    id,
    license: "CC0-1.0",
    licenseUrl: "https://docs.ambientcg.com/license/",
    source: `https://ambientcg.com/a/${id}`,
    download: download.downloadLink,
    archiveSha256: hash(archive),
    resolution: 2048,
    files,
  });
  await writeFile(
    path.join(root, "asset-lock.json"),
    JSON.stringify({ assets }, null, 2) + "\n",
  );
  console.log(
    `Imported ${id}: ${files.reduce((n, f) => n + f.bytes, 0)} bytes`,
  );
}
await writeFile(
  path.join(root, "asset-lock.json"),
  JSON.stringify({ assets }, null, 2) + "\n",
);
