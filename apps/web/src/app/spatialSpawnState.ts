import type { PlayerSpawn } from '../geometry/playerSpawn';
import {
  resolveCardinalHeading,
  type CardinalHeading,
  type SpatialSpawnValidationResult,
} from '../geometry/spatialSpawn';

export type GoldenViewerPhase =
  | 'FIRST_PERSON'
  | 'OVERVIEW'
  | 'SELECTING_START';

export interface GoldenViewerState {
  readonly candidateSpawn: PlayerSpawn | null;
  readonly committedSpawn: PlayerSpawn | null;
  readonly heading: CardinalHeading;
  readonly phase: GoldenViewerPhase;
  readonly status: string;
}

export function createInitialGoldenViewerState(): GoldenViewerState {
  return {
    candidateSpawn: null,
    committedSpawn: null,
    heading: 'north',
    phase: 'OVERVIEW',
    status: 'Choose a start point on the apartment floor.',
  };
}

export function beginGoldenStartSelection(
  current: GoldenViewerState,
): GoldenViewerState {
  return {
    ...current,
    candidateSpawn: null,
    committedSpawn: null,
    phase: 'SELECTING_START',
    status: 'Choose a start point on the apartment floor.',
  };
}

export function resetGoldenViewerState(): GoldenViewerState {
  return createInitialGoldenViewerState();
}

export function applySpatialSpawnValidation(
  current: GoldenViewerState,
  result: SpatialSpawnValidationResult,
): GoldenViewerState {
  if (current.phase !== 'SELECTING_START') {
    return current;
  }
  return result.valid
    ? { ...current, candidateSpawn: result.spawn, status: result.message }
    : { ...current, status: result.message };
}

export function setSpatialSpawnHeading(
  current: GoldenViewerState,
  heading: CardinalHeading,
): GoldenViewerState {
  if (current.phase !== 'SELECTING_START') {
    return current;
  }
  return {
    ...current,
    heading,
    candidateSpawn: current.candidateSpawn
      ? {
          ...current.candidateSpawn,
          headingRadians: resolveCardinalHeading(heading),
        }
      : null,
    status: current.candidateSpawn
      ? `Selected point facing ${heading}.`
      : current.status,
  };
}

export function confirmGoldenStart(current: GoldenViewerState): GoldenViewerState {
  if (current.phase !== 'SELECTING_START' || !current.candidateSpawn) {
    return current;
  }
  return {
    ...current,
    committedSpawn: current.candidateSpawn,
    phase: 'FIRST_PERSON',
    status: 'First-person start committed.',
  };
}

export function returnGoldenOverview(): GoldenViewerState {
  return createInitialGoldenViewerState();
}

export function isGoldenPlayerActive(state: GoldenViewerState): boolean {
  return state.phase === 'FIRST_PERSON' && state.committedSpawn !== null;
}

export function isFirstPersonPlayerActive(
  planId: 'golden' | 'sample',
  sampleMode: 'firstPerson' | 'overview',
  goldenState: GoldenViewerState,
): boolean {
  return planId === 'golden'
    ? isGoldenPlayerActive(goldenState)
    : sampleMode === 'firstPerson';
}
