/** Credential validation and same-certificate selection on an imported FAA fixture. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { searchInstructorsTool } from '../../src/mcp-server/tools/definitions/search-instructors.tool.js';
import { verifyCertificateTool } from '../../src/mcp-server/tools/definitions/verify-certificate.tool.js';
import {
  type AirmenRegistryService,
  initAirmenRegistryService,
} from '../../src/services/airmen/airmen-registry-service.js';
import {
  basicRow,
  certificateRow,
  sourceFetch,
  sourceFiles,
  zipSource,
} from '../helpers/airmen-source.js';
import { renderedResult } from '../helpers/airmen-tools.js';

const id = 'A9999999';
const other = 'A9999998';
const verify = { mode: 'id', uniqueId: id } as const;
const instructor = { lastName: 'FIXTURE', firstName: 'SYNTHETIC' };
const archive = zipSource(
  sourceFiles({
    nonpilotBasic: [basicRow(other)],
    pilotCert: [
      certificateRow(id, true, {
        3: 'P',
        4: 'A',
        6: 'A/AMEL',
        17: 'C/B-737',
        18: 'A/TEST-5',
        19: 'A/TEST5',
        20: 'A/TEST  5',
        21: 'Z/B-777',
        22: 'Y/INSTA',
        7: 'Y/B-737',
        8: 'Z/AMEL',
      }),
      certificateRow(id, true, { 3: 'F', 4: '', 6: 'F/INSTA', 7: 'F/ZORK' }),
      certificateRow(id, true, { 3: 'K', 4: 'Q' }),
    ],
    nonpilotCert: [certificateRow(other, false, { 3: 'P', 4: 'P' })],
  }),
);

describe('credential resolution', () => {
  let directory: string;
  let service: AirmenRegistryService;
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'faa-credentials-'));
    service = initAirmenRegistryService(
      { mirrorDir: directory, includeLocation: false, staleAfterDays: 45, redactPii: true },
      { fetch: sourceFetch(archive) },
    );
    await service.initialize();
  });
  afterAll(() => rm(directory, { recursive: true, force: true }));

  it('keeps recognized misses, slot-level semantics, type aliases and observed undocumented codes', async () => {
    for (const filters of [
      { typeRatings: ['Z/B777'] },
      { ratingCodes: ['Z/AMEL'] },
      { certificateType: 'pilot', certificateLevel: 'A', typeRatings: ['C/B-737'] },
      { certificateType: 'CFI', ratingCodes: ['F/ZORK'] },
      { certificateType: 'flight_instructor', ratingCodes: ['INSTA'] },
      { certificateType: 'K', certificateLevel: 'Q' },
    ]) {
      const result = await service.verifyCertificates({ ...verify, ...filters });
      expect(result.enrichment.totalCount).toBe(1);
      expect(result.data.matches[0]?.airman.uniqueId).toBe(id);
    }
    for (const filters of [
      { certificateType: 'P', certificateLevel: 'S' },
      { typeRatings: ['A/B-737'] },
      { typeRatings: ['S/B-737'] },
      { certificateType: 'P', ratingCodes: ['F/INSTA'] },
      { typeRatings: ['B-737'], ratingCodes: ['INSTA'] },
      { ratingCodes: ['BASIC'] },
    ]) {
      expect((await service.verifyCertificates({ ...verify, ...filters })).data.matches).toEqual(
        [],
      );
    }
    expect(
      (await service.searchInstructors({ ...instructor, ratingCodes: ['F/ZORK'] })).enrichment
        .totalCount,
    ).toBe(1);
  });

  it.each([
    [{ certificateType: 'C' }, 'certificate_types'],
    [{ certificateType: 'F', certificateLevel: 'A' }, 'certificate_levels'],
    [{ ratingCodes: ['IFR'] }, 'ratings'],
    [{ typeRatings: ['DOES NOT EXIST'] }, 'type_ratings'],
  ])('rejects unknown credential filters %j', async (filters, topic) => {
    await expect(
      Promise.resolve().then(() => service.verifyCertificates({ ...verify, ...filters })),
    ).rejects.toMatchObject({
      data: {
        reason: 'invalid_filter',
        retryable: false,
        recovery: { hint: expect.stringContaining(`topic ${topic}`) },
      },
    });
  });

  it('resolves and collapses equivalent designators after preserving the slot level', async () => {
    const result = await service.verifyCertificates({
      ...verify,
      certificateType: 'pilot',
      certificateLevel: 'A',
      typeRatings: [' c/b737 ', 'C/B-737', 'C/B 737'],
    });
    expect(result.enrichment.totalCount).toBe(1);
    expect(result.enrichment.appliedFilters).toMatchObject({
      certificateType: 'P',
      certificateLevel: 'A',
      typeRatings: ['C/B-737'],
    });
  });

  it('preserves CFII and MEI recovery on invalid instructor ratings', async () => {
    await expect(
      service.searchInstructors({ ...instructor, ratingCodes: ['CFII', 'MEI'] }),
    ).rejects.toMatchObject({
      data: {
        reason: 'invalid_filter',
        retryable: false,
        recovery: { hint: expect.stringMatching(/topic ratings.*INSTA.*AME/) },
      },
    });
  });

  it('gives a working CFII retry when the original call constrains pilot level', async () => {
    const pilot = { certificateType: 'P', certificateLevel: 'A' };
    const error = await runToolContract(verifyCertificateTool, {
      ...verify,
      ...pilot,
      ratingCodes: ['CFII'],
    });
    expect(error.structuredContent).toMatchObject({
      error: {
        data: {
          reason: 'invalid_filter',
          recovery: { hint: expect.stringContaining('certificateType F and no certificateLevel') },
        },
      },
    });
    expect(
      await runToolContract(verifyCertificateTool, {
        ...verify,
        certificateType: 'F',
        ratingCodes: ['INSTA'],
      }),
    ).toMatchObject({ structuredContent: { totalCount: 1 } });
  });

  it('prefers exact observed designators and lists candidates for a folded collision', async () => {
    expect(
      (await service.verifyCertificates({ ...verify, typeRatings: ['TEST5'] })).enrichment
        .totalCount,
    ).toBe(1);
    const spaced = await service.verifyCertificates({ ...verify, typeRatings: [' A/TEST  5 '] });
    expect(spaced.enrichment.appliedFilters.typeRatings).toEqual(['A/TEST  5']);
    await expect(
      service.verifyCertificates({ ...verify, typeRatings: ['TEST 5'] }),
    ).rejects.toMatchObject({
      data: {
        reason: 'invalid_filter',
        recovery: { hint: expect.stringMatching(/topic type_ratings.*TEST-5.*TEST5/) },
      },
    });
  });

  it('resolves the designator and queries the people through one lease', async () => {
    const acquire = vi.spyOn(service.mirror, 'acquire');
    try {
      const result = await service.verifyCertificates({ ...verify, typeRatings: ['B737'] });
      expect(result.enrichment.totalCount).toBe(1);
      expect(acquire).toHaveBeenCalledTimes(1);
    } finally {
      acquire.mockRestore();
    }
  });

  it('renders canonical credential filters and semantic recovery on both client surfaces', async () => {
    const found = await runToolContract(verifyCertificateTool, {
      ...verify,
      typeRatings: ['C/B737', 'C/B 737', 'C/B-737'],
    });
    expect(renderedResult(found.content)).toEqual(found.structuredContent);
    expect(found.structuredContent).toMatchObject({
      totalCount: 1,
      appliedFilters: { typeRatings: ['C/B-737'] },
    });
    const miss = await runToolContract(searchInstructorsTool, {
      ...instructor,
      ratingCodes: ['ASME'],
    });
    expect(renderedResult(miss.content)).toEqual(miss.structuredContent);
    expect(miss.structuredContent).toMatchObject({
      totalCount: 0,
      notice: expect.stringContaining('one call per alternative'),
    });
    for (const [call, recovery] of [
      ...['Z/B-737', 'F/B-737', 'Y/B737'].map(
        (code) =>
          [
            () => runToolContract(verifyCertificateTool, { ...verify, typeRatings: [code] }),
            /typeRatings.*bare.*A, C, P, V, T, S/,
          ] as const,
      ),
      ...['Z/INSTA', 'Y/INSTA'].map(
        (code) =>
          [
            () => runToolContract(verifyCertificateTool, { ...verify, ratingCodes: [code] }),
            /ratingCodes.*bare.*U, W/,
          ] as const,
      ),
      [
        () => runToolContract(searchInstructorsTool, { ...instructor, ratingCodes: ['Z/INSTA'] }),
        /ratingCodes.*bare.*U, W/,
      ],
      [
        () => runToolContract(verifyCertificateTool, { ...verify, typeRatings: ['TEST 5'] }),
        /topic type_ratings.*TEST-5.*TEST5/,
      ],
      [
        () =>
          runToolContract(verifyCertificateTool, { ...verify, ratingCodes: ['PRIVATE-SENTINEL'] }),
        /topic ratings/,
      ],
      [
        () =>
          runToolContract(searchInstructorsTool, {
            ...instructor,
            instructorType: 'ground',
            ratingCodes: ['CFII'],
          }),
        /topic ratings.*instructorType flight or both/,
      ],
    ] as const) {
      const error = await call();
      expect(error.isError).toBe(true);
      expect(error.structuredContent).toMatchObject({
        error: {
          data: { reason: 'invalid_filter', recovery: { hint: expect.stringMatching(recovery) } },
        },
      });
      const content = JSON.stringify(error.content);
      expect(content).toContain('invalid_filter');
      expect(content).toMatch(recovery);
      expect(content).not.toContain('PRIVATE-SENTINEL');
    }
  });
});
