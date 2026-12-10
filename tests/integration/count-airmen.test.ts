/** Aggregate counts through both production MCP surfaces over a synthetic source archive. */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countAirmenTool } from '../../src/mcp-server/tools/definitions/count-airmen.tool.js';
import { initAirmenRegistryService } from '../../src/services/airmen/airmen-registry-service.js';
import type { CountInput } from '../../src/services/airmen/contracts.js';
import {
  basicRow,
  certificateRow,
  sourceFetch,
  sourceFiles,
  zipSource,
} from '../helpers/airmen-source.js';
import { renderedResult } from '../helpers/airmen-tools.js';

const ids = [
  'A1000001',
  'A1000002',
  'A1000003',
  'A1000004',
  'A1000005',
  'A1000006',
  'A1000007',
  'A1000008',
] as const;
const archive = zipSource(
  sourceFiles({
    pilotBasic: [
      basicRow(ids[0], { 6: 'FL', 9: 'SO' }),
      basicRow(ids[1], { 6: 'FL', 9: 'SO' }),
      basicRow(ids[2], { 6: 'WA', 8: 'AUSTRALIA', 9: 'FS' }),
      basicRow(ids[3], { 6: '', 8: 'CANADA', 9: 'FS' }),
      basicRow(ids[4], { 6: 'AA', 9: 'FS' }),
      basicRow(ids[5], { 6: 'FM', 9: '' }),
      basicRow(ids[6], { 6: 'GU', 9: 'WP' }),
      basicRow(ids[7], { 6: 'ZZ', 9: 'SO' }),
    ],
    nonpilotBasic: [basicRow(ids[0], { 6: 'WA', 9: 'NM' })],
    pilotCert: [
      certificateRow(ids[0], true, { 4: 'A', 6: 'A/AMEL', 17: 'C/B-737' }),
      certificateRow(ids[0], true, { 4: 'A', 6: 'A/AMEL', 17: 'C/B-737', 18: 'A/B-777' }),
      certificateRow(ids[1], true, { 4: 'A', 6: 'A/AMEL' }),
      certificateRow(ids[1], true, { 4: 'C', 17: 'C/B-737' }),
      ...ids.slice(2).map((id) => certificateRow(id)),
    ],
    nonpilotCert: [certificateRow(ids[0], false, { 3: 'G', 4: '' })],
  }),
);

describe('faa_airmen_count_airmen', () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'faa-count-'));
  });
  afterEach(() => rm(directory, { recursive: true, force: true }));
  const init = (redactPii = true) =>
    initAirmenRegistryService(
      { mirrorDir: directory, includeLocation: true, staleAfterDays: 45, redactPii },
      { fetch: sourceFetch(archive), clock: () => new Date('2026-10-20T00:00:00Z') },
    );

  async function success(input: CountInput) {
    const result = await runToolContract(countAirmenTool, input);
    expect(result.isError).not.toBe(true);
    expect(renderedResult(result.content)).toEqual(result.structuredContent);
    expect(JSON.stringify(result)).not.toMatch(
      /A100000[1-8]|SYNTHETIC|PRIVATE STREET|PRIVATE UNIT|TEST CITY|99999/,
    );
    return result.structuredContent;
  }

  it.each([true, false])(
    'partitions the primary BASIC population in both axes with redaction %s',
    async (redactPii) => {
      await init(redactPii).initialize();
      const state = await success({ groupBy: 'state' });
      expect(state).toMatchObject({
        groupBy: 'state',
        groups: [
          { code: 'AA', count: 1 },
          { code: 'FL', count: 2 },
          { code: 'FM', count: 1 },
          { code: 'GU', count: 1 },
        ],
        noState: 3,
        totalCount: 8,
        piiRedacted: redactPii,
        provenance: { snapshotMonth: '2026-10', includeLocation: true },
      });
      expect(state).not.toHaveProperty('noRegion');
      const region = await success({ groupBy: 'region' });
      expect(region).toMatchObject({
        groupBy: 'region',
        groups: [
          { code: 'FS', count: 3 },
          { code: 'SO', count: 3 },
          { code: 'WP', count: 1 },
        ],
        noRegion: 1,
        totalCount: 8,
        piiRedacted: redactPii,
      });
      expect(region).not.toHaveProperty('noState');
      expect(await success({ groupBy: 'region', state: 'FM' })).toMatchObject({
        groups: [],
        noRegion: 1,
        totalCount: 1,
      });
      expect(await success({ groupBy: 'state', state: 'WA' })).toMatchObject({
        groups: [],
        noState: 0,
        totalCount: 0,
        notice: expect.stringContaining('No primary BASIC'),
      });
    },
  );

  it('counts one person for multiple qualifying certificates and keeps linked credentials together', async () => {
    await init().initialize();
    const filter = {
      state: ' fl ',
      certificateType: 'pilot',
      certificateLevel: 'A',
      ratingCodes: ['AMEL'],
    };
    expect(
      await success({ groupBy: 'region', ...filter, typeRatings: ['C/B737', 'C/B-737'] }),
    ).toMatchObject({
      groups: [{ code: 'SO', count: 1 }],
      noRegion: 0,
      totalCount: 1,
      piiRedacted: true,
      appliedFilters: {
        state: 'FL',
        certificateType: 'P',
        certificateLevel: 'A',
        typeRatings: ['C/B-737'],
      },
    });
    expect(await success({ groupBy: 'state', ...filter, typeRatings: ['A/B-737'] })).toMatchObject({
      groups: [],
      noState: 0,
      totalCount: 0,
    });
  });

  it('returns actionable recovery for invalid filters and unavailable snapshots', async () => {
    const registry = init();
    const call = (input: unknown) => runToolContract(countAirmenTool, input as CountInput);
    const expectError = async (pending: ReturnType<typeof call>, reason: string, hint: string) => {
      const result = await pending;
      const wire = JSON.stringify(result);
      expect(result.isError).toBe(true);
      expect(wire).toContain(reason);
      expect(wire).toContain(hint);
      expect(wire).not.toContain('PRIVATE_REJECTION_SENTINEL');
    };
    await expectError(call({ groupBy: 'state' }), 'mirror_missing', 'topic mirror_status');
    await registry.initialize();
    await expectError(
      call({ groupBy: 'state', ratingCodes: ['PRIVATE-REJECTION-SENTINEL'] }),
      'invalid_filter',
      'topic ratings',
    );
    await expectError(
      call({ groupBy: 'region', state: 'ZZ' }),
      'invalid_filter',
      'two-letter USPS',
    );
    expect((await call({ groupBy: 'country' })).isError).toBe(true);
    expect((await call({ groupBy: 'region', offset: 10000 })).isError).toBe(true);
    await writeFile(join(directory, 'CURRENT'), 'unreadable', 'utf8');
    await expectError(call({ groupBy: 'state' }), 'mirror_unavailable', 'topic mirror_status');
  });
});
