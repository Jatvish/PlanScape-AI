import { describe, expect, it } from 'vitest';

import {
  applySpatialSpawnValidation,
  beginGoldenStartSelection,
  confirmGoldenStart,
  createInitialGoldenViewerState,
  isFirstPersonPlayerActive,
  isGoldenPlayerActive,
  resetGoldenViewerState,
  returnGoldenOverview,
  setSpatialSpawnHeading,
} from './spatialSpawnState';

const validLivingSelection = {
  valid: true as const,
  message: 'Selected Living.',
  spawn: {
    roomId: 'room_living',
    point: [7000, 7000] as const,
    headingRadians: 0,
  },
};

describe('Golden viewer and spatial spawn state', () => {
  it('enters selection without activating or committing first person', () => {
    const overview = createInitialGoldenViewerState();
    const selecting = beginGoldenStartSelection(overview);

    expect(overview.phase).toBe('OVERVIEW');
    expect(selecting).toMatchObject({
      phase: 'SELECTING_START',
      candidateSpawn: null,
      committedSpawn: null,
    });
    expect(isGoldenPlayerActive(selecting)).toBe(false);
  });

  it('sets only a candidate for a valid floor point', () => {
    const selecting = beginGoldenStartSelection(
      createInitialGoldenViewerState(),
    );
    const selected = applySpatialSpawnValidation(
      selecting,
      validLivingSelection,
    );

    expect(selected.phase).toBe('SELECTING_START');
    expect(selected.candidateSpawn).toEqual(validLivingSelection.spawn);
    expect(selected.committedSpawn).toBeNull();
    expect(isGoldenPlayerActive(selected)).toBe(false);
  });

  it('keeps the previous marker when a later click is invalid', () => {
    const selected = applySpatialSpawnValidation(
      beginGoldenStartSelection(createInitialGoldenViewerState()),
      validLivingSelection,
    );
    const rejected = applySpatialSpawnValidation(selected, {
      valid: false,
      code: 'NOT_ON_WALKABLE_FLOOR',
      message: 'Not on walkable apartment floor.',
    });

    expect(rejected.candidateSpawn).toBe(selected.candidateSpawn);
    expect(rejected.status).toBe('Not on walkable apartment floor.');
  });

  it('updates candidate heading without committing or entering first person', () => {
    const selected = applySpatialSpawnValidation(
      beginGoldenStartSelection(createInitialGoldenViewerState()),
      validLivingSelection,
    );
    const east = setSpatialSpawnHeading(selected, 'east');

    expect(east.phase).toBe('SELECTING_START');
    expect(east.heading).toBe('east');
    expect(east.candidateSpawn?.headingRadians).toBe(-Math.PI / 2);
    expect(east.committedSpawn).toBeNull();
    expect(isGoldenPlayerActive(east)).toBe(false);
  });

  it('activates first person only after Start here commits a candidate', () => {
    const noCandidate = beginGoldenStartSelection(
      createInitialGoldenViewerState(),
    );
    expect(confirmGoldenStart(noCandidate)).toBe(noCandidate);

    const selected = applySpatialSpawnValidation(
      noCandidate,
      validLivingSelection,
    );
    const committed = confirmGoldenStart(selected);
    expect(committed.phase).toBe('FIRST_PERSON');
    expect(committed.committedSpawn).toBe(selected.candidateSpawn);
    expect(isGoldenPlayerActive(committed)).toBe(true);
  });

  it('returns, cancels, and switches plans with both spawns cleared', () => {
    const committed = confirmGoldenStart(
      applySpatialSpawnValidation(
        beginGoldenStartSelection(createInitialGoldenViewerState()),
        validLivingSelection,
      ),
    );
    expect(returnGoldenOverview()).toEqual(createInitialGoldenViewerState());
    expect(resetGoldenViewerState()).toEqual(createInitialGoldenViewerState());
    expect(committed.committedSpawn).not.toBeNull();
    expect(returnGoldenOverview()).toEqual(createInitialGoldenViewerState());
  });

  it('preserves SAMPLE direct entry while Golden requires a committed spawn', () => {
    const overview = createInitialGoldenViewerState();
    const selecting = beginGoldenStartSelection(overview);
    expect(isFirstPersonPlayerActive('sample', 'firstPerson', overview)).toBe(
      true,
    );
    expect(isFirstPersonPlayerActive('sample', 'overview', overview)).toBe(
      false,
    );
    expect(isFirstPersonPlayerActive('golden', 'firstPerson', selecting)).toBe(
      false,
    );
  });
});
