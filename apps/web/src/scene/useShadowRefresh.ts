import { useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import { refreshStaticShadows } from './staticShadows';

/** Suspense completion can add a caster after the parent's edited-state
 * revision has rendered. Refresh on mount/change and removal, too. */
export function useShadowRefresh(revision: unknown) {
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    const refresh = () => refreshStaticShadows(gl, invalidate);
    refresh();
    return refresh;
  }, [gl, invalidate, revision]);
}
