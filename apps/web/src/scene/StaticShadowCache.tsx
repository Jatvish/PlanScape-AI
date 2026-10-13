import { useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import { cacheStaticShadows } from './staticShadows';
import { useShadowRefresh } from './useShadowRefresh';

/** Scoped to the apartment canvas. Camera travel and avatar animation reuse
 * maps; scene/light edits and asset mounts/removals still refresh them. */
export function StaticShadowCache({ revision }: { readonly revision: unknown }) {
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    const cache = cacheStaticShadows(gl, invalidate);
    return cache.dispose;
  }, [gl, invalidate]);
  useShadowRefresh(revision);
  return null;
}
