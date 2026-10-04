import { Component, type ReactNode } from 'react';

/** Keep asset/network failures local; never unmount the apartment canvas. */
export class AssetBoundary extends Component<{
  readonly children: ReactNode;
  readonly fallback: ReactNode;
}, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
