import type { ComponentProps } from 'react';
import { LazyFeature } from '../app/LazyFeature';
import type { InteriorsPanel } from './InteriorsPanel';

const load = () => import('./InteriorsPanel').then(module => ({ default: module.InteriorsPanel }));

/** Shared by both viewers so the Beta workspace does not eagerly import the studio. */
export function LazyInteriorsPanel(props: ComponentProps<typeof InteriorsPanel>) {
  return <LazyFeature load={load} componentProps={props} label="Interior studio" layout="studio" onCancel={props.onClose} />;
}
