/** Aggregate counts through both production MCP surfaces over a synthetic source archive. */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import Database from 'better-sqlite3';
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
      basicRow(ids[0], { 6: 'FL', 9: 'SO', 10: '3', 11: '122025', 13: '20261201' }),
      basicRow(ids[0], { 6: 'FL', 9: 'SO', 10: '2', 12: '112026' }),
      basicRow(ids[1], { 6: 'FL', 9: 'SO', 10: '3', 11: '122025', 13: '20261201' }),
      basicRow(ids[2], { 6: 'WA', 8: 'AUSTRALIA', 9: 'FS', 10: 'Q' }),
      basicRow(ids[3], { 6: '', 8: 'CANADA', 9: 'FS', 14: 'NOTADATE' }),
      basicRow(ids[4], { 6: 'AA', 9: 'FS' }),
      basicRow(ids[5], { 6: 'FM', 9: '' }),
      basicRow(ids[6], { 6: 'GU', 9: 'WP' }),
      basicRow(ids[7], { 6: 'ZZ', 9: 'SO' }),
    ],
    nonpilotBasic: [
      basicRow(ids[0], { 6: 'WA', 9: 'NM', 10: '1', 11: '072025' }),
      basicRow(ids[1], { 10: '1', 14: '20260601' }),
      basicRow(ids[1], { 10: '3', 11: '122025', 13: '20261201' }),
    ],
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
    const rendered = renderedResult(result.content);
    expect(rendered).toEqual(result.structuredContent);
    expect(JSON.stringify(result)).not.toMatch(
      /A100000[1-8]|SYNTHETIC|PRIVATE STREET|PRIVATE UNIT|TEST CITY|99999/,
    );
    return rendered;
  }

  it.each([true, false])(
    'partitions the primary BASIC population in both axes with redaction %s',
    async (redactPii) => {
      await init(redactPii).initialize();
      const state = await success({ groupBy: 'state' });
      expect(state).not.toHaveProperty('medicalBreakdown');
      expect(await success({ groupBy: 'state', includeMedicalBreakdown: false })).toEqual(state);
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

  it.each(['legacy', 'current'])(
    'reconciles one intact medical record per person on %s snapshots',
    async (layout) => {
      const { provenance } = await init(false).initialize();
      if (!provenance) throw new Error('Missing fixture provenance');
      if (layout === 'legacy') {
        const db = new Database(join(directory, provenance.generationId, 'mirror.sqlite'));
        try {
          db.exec(`UPDATE snapshot_metadata SET metadata=json_set(metadata,'$.schemaVersion',1);
          UPDATE schema_version SET version=1;`);
        } finally {
          db.close();
        }
      }
      const blank = {
        medicalDate: false,
        medicalExpireDate: false,
        basicMedCourseDate: false,
        basicMedCmecDate: false,
      };
      const disclaimer =
        'FAA medical fields are informational and are not authoritative evidence of medical certification, fitness, or eligibility to operate.';
      for (const groupBy of ['state', 'region'] as const) {
        const state = groupBy === 'state';
        const input = { groupBy, includeMedicalBreakdown: true };
        const result = await success(input);
        expect(result).toMatchObject({
          ...(await success({ groupBy })),
          notice: expect.stringContaining(disclaimer),
        });
        expect(JSON.stringify(result)).not.toMatch(
          /122025|112026|072025|20261201|20260601|NOTADATE/,
        );
        const code = state ? 'FL' : 'SO';
        const second = {
          ...blank,
          code,
          count: 1,
          medicalClass: { code: '2', description: 'Second' },
          medicalExpireDate: true,
        };
        const third = {
          ...blank,
          code,
          count: 1,
          medicalClass: { code: '3', description: 'Third' },
          medicalDate: true,
          basicMedCourseDate: true,
        };
        const foreign = [
          { ...blank, code: state ? null : 'FS', count: 1, basicMedCmecDate: true },
          { ...blank, code: state ? null : 'FS', count: 1, medicalClass: { code: 'Q' } },
        ];
        const empty = (value: string | null) => ({ ...blank, code: value, count: 1 });
        expect(result).toHaveProperty(
          'medicalBreakdown',
          state
            ? [empty(null), ...foreign, empty('AA'), second, third, empty('FM'), empty('GU')]
            : [empty(null), empty('FS'), ...foreign, empty('SO'), second, third, empty('WP')],
        );
        expect(
          await success({
            ...input,
            certificateType: 'P',
            certificateLevel: 'A',
            typeRatings: ['C/B737'],
          }),
        ).toMatchObject({ medicalBreakdown: [second], totalCount: 1 });
        expect(await success({ ...input, state: 'WA' })).toMatchObject({
          medicalBreakdown: [],
          totalCount: 0,
          notice: expect.stringContaining(disclaimer),
        });
      }
    },
  );

  it.each([true, false])(
    'groups primary countries with redaction %s and routes annual questions separately',
    async (redactPii) => {
      await init(redactPii).initialize();
      const result = await success({ groupBy: 'country' });
      expect(result).toMatchObject({
        groupBy: 'country',
        groups: [
          { code: 'AUSTRALIA', count: 1 },
          { code: 'CANADA', count: 1 },
          { code: 'USA', count: 6 },
        ],
        noCountry: 0,
        totalCount: 8,
        piiRedacted: redactPii,
        appliedFilters: { groupBy: 'country' },
        notice: expect.stringContaining('faa_airmen_get_statistics'),
      });
      expect(result).not.toHaveProperty('noState');
      expect(result).not.toHaveProperty('noRegion');
      expect(await success({ groupBy: 'country', state: 'WA' })).toMatchObject({
        groups: [],
        noCountry: 0,
        totalCount: 0,
      });
      expect(
        await success({
          groupBy: 'country',
          state: 'FL',
          certificateType: 'P',
          certificateLevel: 'A',
          typeRatings: ['C/B737'],
        }),
      ).toMatchObject({
        groups: [{ code: 'USA', count: 1 }],
        noCountry: 0,
        totalCount: 1,
      });
    },
  );

  it('keeps historical and clipped country text distinct and reconciles the blank cohort', async () => {
    const labels = ['BURMA', 'MYANMAR', 'UNITED ARAB EMIRAT', '', 'BURMA'];
    const files = sourceFiles({
      pilotBasic: labels.map((label, i) =>
        basicRow(ids[i], { 6: '', 8: label, 10: i === 0 ? '3' : '' }),
      ),
      pilotCert: labels.map((_, i) => certificateRow(ids[i])),
      nonpilotBasic: [basicRow(ids[0], { 8: 'CANADA' })],
      nonpilotCert: [certificateRow(ids[0], false, { 3: 'G', 4: '' })],
    });
    await initAirmenRegistryService(
      { mirrorDir: directory, includeLocation: false, staleAfterDays: 45, redactPii: false },
      { fetch: sourceFetch(zipSource(files)), clock: () => new Date('2026-10-20T00:00:00Z') },
    ).initialize();
    expect(await success({ groupBy: 'country', includeMedicalBreakdown: true })).toMatchObject({
      groups: [
        { code: 'BURMA', count: 2 },
        { code: 'MYANMAR', count: 1 },
        { code: 'UNITED ARAB EMIRAT', count: 1 },
      ],
      medicalBreakdown: [
        { code: null, count: 1 },
        { code: 'BURMA', count: 1 },
        { code: 'BURMA', count: 1, medicalClass: { code: '3' } },
        { code: 'MYANMAR', count: 1 },
        { code: 'UNITED ARAB EMIRAT', count: 1 },
      ],
      noCountry: 1,
      totalCount: 5,
    });
  });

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
      expect(result.structuredContent).toMatchObject({
        error: { data: { reason, recovery: { hint: expect.stringContaining(hint) } } },
      });
      expect(JSON.stringify(result.content)).toContain(hint);
      expect(wire).not.toContain('PRIVATE_REJECTION_SENTINEL');
    };
    await expectError(call({ groupBy: 'state' }), 'mirror_missing', 'topic mirror_status');
    await expectError(
      call({ groupBy: 'state', includeMedicalBreakdown: true }),
      'pii_redacted',
      'omit includeMedicalBreakdown',
    );
    await expectError(
      call({ groupBy: 'city', includeMedicalBreakdown: true }),
      'invalid_arguments',
      'groupBy',
    );
    await expectError(
      call({ groupBy: 'state', state: 'ZZ', includeMedicalBreakdown: true }),
      'pii_redacted',
      'omit includeMedicalBreakdown',
    );
    await registry.initialize();
    for (const filter of [{ ratingCodes: ['Z/INSTA'] }, { typeRatings: ['Z/B-737'] }])
      await expectError(call({ groupBy: 'state', ...filter }), 'invalid_filter', 'bare');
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
    await expectError(call({ groupBy: 'continent' }), 'invalid_arguments', 'groupBy');
    await expectError(
      call({ groupBy: 'country', includeMedicalBreakdown: true }),
      'pii_redacted',
      'omit includeMedicalBreakdown',
    );
    expect((await call({ groupBy: 'region', offset: 10000 })).isError).toBe(true);
    await writeFile(join(directory, 'CURRENT'), 'unreadable', 'utf8');
    await expectError(call({ groupBy: 'state' }), 'mirror_unavailable', 'topic mirror_status');
  });
});
