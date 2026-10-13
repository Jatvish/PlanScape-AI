import { createElement, lazy, Suspense, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AssetBoundary } from '../interiors/AssetBoundary';
import { usePanelFocus } from '../ui/usePanelFocus';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure } from '../ui/failures';

interface Props<P extends object> {
  readonly load: () => Promise<{ default: ComponentType<P> }>;
  readonly componentProps: P;
  readonly label: string;
  readonly layout: 'workspace' | 'studio' | 'scene';
  readonly onCancel: () => void;
  readonly renderNotice?: (notice: ReactNode) => ReactNode;
}

function FeatureNotice({ label, layout, failed, onCancel }: {
  readonly label: string; readonly layout: 'workspace' | 'studio' | 'scene';
  readonly failed: boolean; readonly onCancel: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const [failure] = useState(() => createFailure('feature', 'FEATURE_LOAD_FAILED', { resource: label.toLowerCase().replaceAll(' ', '-') }));
  usePanelFocus(ref, layout !== 'scene');
  return <section ref={ref} tabIndex={-1} aria-label={`${label} ${failed ? 'loading error' : 'loading'}`}
    className={`feature-load feature-load--${layout}`} role={failed ? undefined : 'status'} aria-live="polite">
    <strong>{failed ? `Could not load ${label}.` : `Loading ${label}…`}</strong>
    {failed && <FailureNotice failure={failure} compact />}
    <div className="feature-load__actions">
      <button type="button" onClick={onCancel}>{layout === 'studio' ? 'Close studio' : 'Return to 3D viewer'}</button>
    </div>
  </section>;
}

/** A local boundary: a slow/failed optional chunk never replaces the whole app. */
export function LazyFeature<P extends object>({ load, componentProps, label, layout, onCancel, renderNotice }: Props<P>) {
  const Loaded = useMemo(() => lazy(load), [load]);
  function notice(failed: boolean) {
    const content = <FeatureNotice label={label} layout={layout} failed={failed} onCancel={onCancel} />;
    return renderNotice ? renderNotice(content) : content;
  }
  return <AssetBoundary fallback={notice(true)}>
    <Suspense fallback={notice(false)}>{createElement(Loaded, componentProps)}</Suspense>
  </AssetBoundary>;
}
