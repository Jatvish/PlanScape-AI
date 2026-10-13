import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import { parseUploadWorkspaceState } from '../app/uploadWorkspace';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { sampleApartment } from '../fixtures/sampleApartment';
import type { ProposalOpening, ReconstructionProposal } from './reconstructionTypes';
import { parseReconstructionWorkspaceState } from './reconstructionWorkspace';
import { combineOpeningSizes, emptyOpeningScheduleReview, parseOpeningScheduleReview, scheduleLength, scheduleLinkError, scheduleRowSizes, type OpeningScheduleRow } from './openingScheduleReview';
import { OpeningSuggestionReview } from './OpeningSuggestionReview';
import fixture from './fixtures/missouri-2017-schedules.json';

const opening = { id: 'door-1', kind: 'door', code: 'D1', provenance: { sourceEvidenceIds: ['source-door'] }, associatedRoomCandidateIds: [], warnings: [] } as unknown as ProposalOpening;
const source = { id: 'source-door', pageIndex: 0, kind: 'door', rawArchitecturalCode: 'D1', normalizedCode: 'D1' } as OpeningEvidence;
const proposal = { version: '1.0', metadata: { proposalId: 'proposal-1', sourceFilename: 'plan.pdf' }, rooms: [], walls: [], openings: [opening], diagnostics: [] } as unknown as ReconstructionProposal;
const row: OpeningScheduleRow = { id: 'row', pageIndex: 1, sheetLabel: 'A-601', kind: 'door', code: 'D1', widthRaw: '900', heightRaw: '2100', sillRaw: '', unit: 'mm', sizeMeaning: 'nominal', notes: 'Frame allowance unconfirmed' };
const review = { ...emptyOpeningScheduleReview(proposal), rows: [row], links: [{ openingId: opening.id, rowId: row.id, apertureConfirmed: true }] };
const evidence = { version: '1.0', source: { filename: 'plan.pdf', pages: [{ pageIndex: 0 }, { pageIndex: 1 }] }, openings: [source], rooms: [], annotations: [], dimensions: [], units: { detectedUnit: 'mm' }, extractionMetadata: {} } as unknown as ArchitecturalEvidence;
const workspace = { proposal, openingScheduleReview: review, review: { version: '1.0', proposalId: 'proposal-1', reviewId: 'review', reviewedAt: '2026-10-06', decisions: [], roomAdditions: [], openingAdditions: [], wallAdditions: [], exteriorEdgeAdditions: [] } };

describe('dedicated schedule page review', () => {
  it('converts only written cell or metric column units; missing sills remain unknown', () => {
    expect(scheduleRowSizes(row, [row])).toMatchObject({ widthMm: { valueMm: 900 }, heightMm: { valueMm: 2100 }, sillHeightMm: { valueMm: null } });
    expect(scheduleLength('900', 'unknown')).toBeNull();
    expect(scheduleLength('3.0', 'ft_in')).toBeNull();
    expect(scheduleLength('90 cm', 'mm')).toBe(900);
    expect(scheduleLength('0', 'mm')).toBeNull();
    expect(scheduleLength('0', 'mm', true)).toBe(0);
  });
  it('retains duplicate-row conflicts on one schedule and requires explicit scope choices across pages', () => {
    const conflict = { ...row, id: 'row-2', widthRaw: '1000' };
    expect(scheduleRowSizes(row, [row, conflict]).widthMm.status).toBe('conflict');
    expect(scheduleRowSizes(row, [row, { ...conflict, pageIndex: 2 }]).widthMm.valueMm).toBe(900);
    expect(scheduleRowSizes(row, [row, { ...conflict, sheetLabel: 'First floor' }]).widthMm.valueMm).toBe(900);
    expect(scheduleRowSizes(row, [row, { ...conflict, widthRaw: '?' }]).widthMm.status).toBe('conflict');
  });
  it('links codes/types exactly across source pages without guessing D1/D10 or door/window identity', () => {
    expect(scheduleLinkError(row, opening, [source])).toBeNull();
    for (const changed of [{ ...row, code: 'D10' }, { ...row, kind: 'window' as const }]) expect(scheduleLinkError(changed, opening, [source])).toContain('exactly');
    expect(scheduleLinkError(row, opening, [{ ...source, rawArchitecturalCode: 'D10' }])).toContain('disagrees');
    expect(scheduleLinkError(row, opening, [])).toContain('source page');
    expect(scheduleLinkError(row, opening, [source, { ...source, pageIndex: 2 }])).toContain('source page');
  });
  it('does not hide a conflict between plan-page text and a chosen schedule row', () => {
    const a = scheduleRowSizes(row, [row]);
    const b = scheduleRowSizes({ ...row, widthRaw: '1000' }, [{ ...row, widthRaw: '1000' }]);
    expect(combineOpeningSizes(a, b).widthMm).toMatchObject({ status: 'conflict', valueMm: null });
    expect(combineOpeningSizes(a, b).heightMm.valueMm).toBe(2100);
  });
  it('persists source-bound links and raw notes without mutating evidence, proposal or structural review', () => {
    const before = JSON.stringify({ evidence, workspace });
    const saved = parseUploadWorkspaceState({ evidenceResponse: { evidence, warnings: [] }, reconstruction: workspace });
    expect(saved?.reconstruction?.openingScheduleReview).toEqual(review);
    expect(JSON.stringify({ evidence, workspace })).toBe(before);
    expect(saved?.reconstruction?.review).toEqual(workspace.review);
  });
  it.each([
    { ...review, proposalId: 'other' }, { ...review, sourceFilename: 'other.pdf' },
    { ...review, rows: [{ ...row, pageIndex: 7 }] }, { ...review, rows: [row, row] },
    { ...review, rows: [{ ...row, pageIndex: NaN }] }, { ...review, rows: [{ ...row, unit: 'pixels' }] },
    { ...review, links: [...review.links, ...review.links] },
    { ...review, links: [{ ...review.links[0], rowId: 'missing' }] },
    { ...review, links: [{ ...review.links[0], openingId: 'missing' }] },
    { ...review, links: [{ ...review.links[0], apertureConfirmed: 'yes' }] },
  ])('rejects malformed/foreign/dangling schedule notes (%j)', (invalid) => {
    expect(parseOpeningScheduleReview(invalid, proposal, evidence)).toBeNull();
    const saved = parseUploadWorkspaceState({ evidenceResponse: { evidence, warnings: [] }, reconstruction: { ...workspace, openingScheduleReview: invalid } });
    expect(saved?.reconstruction?.openingScheduleReview).toBeUndefined();
    expect(saved?.reconstruction?.scheduleRestoreWarning).toContain('not restored');
    expect(saved?.reconstruction?.review).toEqual(workspace.review);
  });
  it('opens legacy projects with no schedule metadata', () => {
    const legacy = { proposal, review: workspace.review };
    expect(parseReconstructionWorkspaceState(legacy)).toEqual(legacy);
  });
  it('rejects malformed source codes without throwing away the structural review', () => {
    const malformedEvidence = { ...evidence, openings: [{ ...source, rawArchitecturalCode: 42 }] };
    const saved = parseUploadWorkspaceState({ evidenceResponse: { evidence: malformedEvidence, warnings: [] }, reconstruction: workspace });
    expect(saved?.reconstruction?.openingScheduleReview).toBeUndefined();
    expect(saved?.reconstruction?.review).toEqual(workspace.review);
    expect(saved?.reconstruction?.scheduleRestoreWarning).toContain('not restored');
  });
  it('rejects malformed proposal references without throwing away the structural review', () => {
    const malformedWorkspace = { ...workspace, proposal: { ...proposal, openings: [{ ...opening, provenance: null }] } };
    const saved = parseUploadWorkspaceState({ evidenceResponse: { evidence, warnings: [] }, reconstruction: malformedWorkspace });
    expect(saved?.reconstruction?.openingScheduleReview).toBeUndefined();
    expect(saved?.reconstruction?.review).toEqual(workspace.review);
  });
  it('round-trips schedule notes/links through the real saved project envelope', () => {
    const project = { ...createCatalogPlanProject('golden', []), uploadWorkspace: { evidenceResponse: { evidence, warnings: [], evaluation: null, savedOutputPath: null }, reconstruction: workspace } };
    const restored = parsePlanScapeProject(JSON.parse(JSON.stringify(project)));
    expect(restored.uploadWorkspace?.reconstruction?.openingScheduleReview).toEqual(review);
    expect(restored.uploadWorkspace?.reconstruction?.review).toEqual(workspace.review);
    expect(restored.uploadWorkspace?.evidenceResponse.evidence).toEqual(evidence);
  });
  it('does not offer unconfirmed nominal rows as sizes to copy', () => {
    const markup = renderToStaticMarkup(createElement(OpeningSuggestionReview, {
      openings: [opening], rooms: [], additions: [], selectedId: opening.id, rejectedIds: new Set<string>(), floorPlan: sampleApartment, calibrated: true, preparingWalls: false,
      onSelect: vi.fn(), onBegin: vi.fn(), onChange: vi.fn(), onToggleRejected: vi.fn(), onPrepareWalls: vi.fn(), openingEvidence: [source], scheduleReview: { ...review, links: [{ ...review.links[0], apertureConfirmed: false }] }, onScheduleChange: vi.fn(), sourcePages: evidence.source.pages,
    }));
    expect(markup).toContain('Door / window schedule on another page');
    expect(markup).toContain('Copy available sizes to fields');
    expect(markup).not.toContain('900 mm');
    expect(markup).toContain('disabled=""');
  });
  it('shows confirmed cross-page suggestions but keeps geometry fields blank until explicitly copied', () => {
    const markup = renderToStaticMarkup(createElement(OpeningSuggestionReview, {
      openings: [opening], rooms: [], additions: [], selectedId: opening.id, rejectedIds: new Set<string>(), floorPlan: sampleApartment, calibrated: true, preparingWalls: false,
      onSelect: vi.fn(), onBegin: vi.fn(), onChange: vi.fn(), onToggleRejected: vi.fn(), onPrepareWalls: vi.fn(), openingEvidence: [source], scheduleReview: review, onScheduleChange: vi.fn(), sourcePages: evidence.source.pages,
    }));
    expect(markup).toContain('900 mm');
    expect(markup).toContain('value=""');
    expect(markup).toContain('Human transcription');
  });
});

describe('actual public schedule source (manual transcription, not extraction accuracy)', () => {
  it('retains the original PDF bytes bound to the reviewed facts', () => {
    const bytes = readFileSync(new URL('../../../../docs/references/public-plans/missouri-2017.pdf', import.meta.url));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(fixture.source.sha256);
  });
  it.each(fixture.reviewedPrintedValuesMm)('converts printed source row $rowId without asserting aperture sizes', (fact) => {
    const sourceRow = fixture.rows.find((item) => item.id === fact.rowId)! as OpeningScheduleRow;
    const sizes = scheduleRowSizes(sourceRow, fixture.rows as OpeningScheduleRow[]);
    expect(sizes.widthMm.valueMm).toBeCloseTo(fact.widthMm, 6);
    expect(sizes.heightMm.valueMm).toBeCloseTo(fact.heightMm, 6);
    if (fact.sillHeightMm === null) expect(sizes.sillHeightMm.valueMm).toBeNull();
    else expect(sizes.sillHeightMm.valueMm).toBeCloseTo(fact.sillHeightMm, 6);
    expect(sourceRow.sizeMeaning).toBe('unknown');
    expect([42, 43]).toContain(sourceRow.pageIndex);
  });
});
