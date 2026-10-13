import { useState } from 'react';
import manifest from './furnitureThumbnailManifest.json';
import type { FurnitureKind } from './interiorTypes';

const images: Readonly<Record<string, { readonly file: string }>> = manifest.items;

/** Pre-rendered from FurnitureShape. The catalogue grid creates no 3D contexts
 * and does not fetch meshes; only the selected large preview loads a model. */
export function FurnitureThumbnail({ kind }: { readonly kind: FurnitureKind }) {
  const [failed, setFailed] = useState(false);
  const record = images[kind];
  return <span className="furniture-thumbnail" aria-hidden="true">
    {record && !failed ? <img
      alt=""
      decoding="async"
      height={240}
      loading="lazy"
      onError={() => setFailed(true)}
      src={`${import.meta.env.BASE_URL}assets/catalogue/${record.file}`}
      width={320}
    /> : <span>Preview unavailable</span>}
  </span>;
}
