/**
 * @fileoverview FAA workbook coordinates checked through both MCP result surfaces.
 * @module tests/integration/get-statistics
 */

import type { z } from '@cyanheads/mcp-ts-core';
import { createMockContext, runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { beforeEach, expect, it } from 'vitest';
import { getStatisticsTool } from '../../src/mcp-server/tools/definitions/get-statistics.tool.js';
import {
  getAirmenRegistryService,
  initAirmenRegistryService,
} from '../../src/services/airmen/airmen-registry-service.js';
import { getStatistics } from '../../src/services/airmen/airmen-statistics.js';
import { renderedResult } from '../helpers/airmen-tools.js';

function init(redactPii = true, clampLimits = true) {
  initAirmenRegistryService({
    mirrorDir: '/unused',
    includeLocation: false,
    staleAfterDays: 45,
    redactPii,
    clampLimits,
  });
}
beforeEach(() => init());

type Input = z.input<typeof getStatisticsTool.input>;
async function success(input: Input) {
  const result = await runToolContract(getStatisticsTool, input);
  expect(result.isError).not.toBe(true);
  const rendered = renderedResult(result.content);
  expect(rendered).toEqual(result.structuredContent);
  return rendered;
}

const atp = { measure: 'held_by_state', certificate: 'airline_transport' } as const;

it('isolates table footnotes between in-process queries', () => {
  const query = () =>
    getStatistics(atp, getAirmenRegistryService().config, createMockContext()).data.tables[0]!
      .footnotes;
  const first = query();
  expect(first.length).toBeGreaterThan(0);
  first.push('caller annotation');
  expect(query()).not.toContain('caller annotation');
});

it.each([true, false])(
  'keeps FAA totals separate without a mirror, redaction %s',
  async (redactPii) => {
    init(redactPii);
    expect(await success({ ...atp, limit: 2 })).toMatchObject({
      rows: [
        {
          table: 5,
          area: 'Total',
          label: 'Airline Transport',
          value: 188656,
          period: '2025-12-31',
        },
        { table: 5, area: 'United States--Total', value: 182983 },
      ],
      totalCount: 75,
      nextOffset: 2,
      piiRedacted: redactPii,
    });
    expect(await success({ ...atp, measure: 'held', fromYear: 2025 })).toMatchObject({
      rows: [{ table: 1, group: 'Airplane', value: 181742 }],
    });
    expect(await success({ ...atp, measure: 'issued', fromYear: 2025 })).toMatchObject({
      rows: [{ table: 17, period: '2025', value: 7714 }],
    });
    expect(await success({ ...atp, measure: 'average_age', fromYear: 2025 })).toMatchObject({
      rows: [{ table: 13, value: 50.2, unit: 'years' }],
    });
  },
);

it('retains regional and military areas without inventing state entries', async () => {
  const alaska = await success({ ...atp, state: ' ak ' });
  expect(alaska).toMatchObject({
    rows: [{ area: 'Alaskan Region--Total', value: 2541 }],
    notice: expect.stringContaining('no separate Alaska'),
  });
  expect(alaska.rows).toEqual([expect.not.objectContaining({ state: 'AK' })]);
  for (const [state, value] of [
    ['wa', 7065],
    ['CA', 12980],
    ['AA', 4],
    ['AE', 61],
    ['AP', 40],
    ['PW', 0],
  ] as const) {
    expect(await success({ ...atp, state })).toMatchObject({
      totalCount: 1,
      rows: [{ state: state.toUpperCase(), value }],
    });
  }
  expect(
    await success({ measure: 'held_by_state', state: 'WA', certificate: 'mechanic' }),
  ).toMatchObject({
    rows: [{ table: 14, value: 12253, group: 'Non Pilot' }],
    tables: [
      { table: 14, footnotes: expect.arrayContaining([expect.stringContaining('under 70')]) },
    ],
    notice: expect.stringContaining('under 70'),
    sourceUrl: expect.stringContaining('2025_Active_Civil_Airmen_Statistics_FINAL.xlsx'),
    provenance: null,
  });
});

it('preserves non-applicable ages, original zeroes and differing published totals', async () => {
  const ages = { measure: 'average_age', certificate: 'remote_pilot' } as const;
  expect(await success({ ...ages, fromYear: 2015, toYear: 2016 })).toMatchObject({
    totalCount: 2,
    rows: [
      { value: 42.7, year: 2016 },
      { value: 'N/Ap', year: 2015 },
    ],
  });
  expect(await success({ ...ages, certificate: 'sport', toYear: 2001 })).toMatchObject({
    rows: [{ value: 'N/Ap' }],
  });
  expect(
    await success({ measure: 'issued', certificate: 'flight_navigator', fromYear: 2025 }),
  ).toMatchObject({ rows: [{ value: 0, unit: 'count' }] });
  expect(await success({ measure: 'held', limit: 1 })).toMatchObject({ rows: [{ value: 887519 }] });
  expect(await success({ measure: 'held_by_state', limit: 1 })).toMatchObject({
    rows: [{ value: 887518 }],
  });
});

it('walks a filtered series through its final and past-end pages', async () => {
  const input = { ...atp, measure: 'held', limit: 4 } as const;
  for (const [offset, year, returnedCount, nextOffset] of [
    [0, 2025, 4, 4],
    [4, 2021, 4, 8],
    [8, 2017, 2, null],
  ] as const) {
    const result = await success({ ...input, offset });
    expect(result).toMatchObject({
      totalCount: 10,
      returnedCount,
      nextOffset,
      hasMore: nextOffset !== null,
    });
    expect(result.rows).toMatchObject(
      Array.from({ length: returnedCount }, (_, i) => ({ year: year - i })),
    );
  }
  expect(await success({ ...input, offset: 10 })).toMatchObject({
    rows: [],
    totalCount: 10,
    returnedCount: 0,
    hasMore: false,
    nextOffset: null,
    notice: expect.stringContaining('offset 0'),
  });
});

it('pages across the pilot and nonpilot table boundary after filtering', async () => {
  const all = { measure: 'held_by_state' } as const;
  expect(await success(all)).toMatchObject({ totalCount: 1275, returnedCount: 25, nextOffset: 25 });
  expect(await success({ ...all, offset: 599, limit: 2 })).toMatchObject({
    rows: [
      { table: 5, certificate: 'remote_pilot', value: 2724 },
      { table: 14, certificate: 'nonpilot_total', value: 850973 },
    ],
  });
  expect(await success({ ...all, offset: 1000, limit: 501 })).toMatchObject({
    returnedCount: 275,
    appliedFilters: { limit: 500 },
    notice: expect.stringContaining('501 was reduced to 500'),
    nextOffset: null,
  });
  expect(await success({ ...all, limit: 500 })).toMatchObject({
    returnedCount: 500,
    nextOffset: 500,
  });
  expect(await success({ ...all, offset: 10001 })).toMatchObject({ rows: [], totalCount: 1275 });
  expect(await success({ ...all, state: 'WA', offset: 8, limit: 1 })).toMatchObject({
    totalCount: 17,
    rows: [{ table: 14, value: 28952 }],
  });
});

it('accepts form blanks on optional fields and repairs enum casing and whitespace', async () => {
  const form: unknown = { measure: ' HELD ', certificate: '', state: '' };
  expect(await success(form as Input)).toMatchObject({ totalCount: 220 });
  for (const measure of ['held', 'issued', 'average_age', 'held_by_state'] as const) {
    const query = { measure, certificate: 'airline_transport', limit: 1 } as const;
    expect(await success({ ...query, state: '  ' })).toEqual(await success(query));
  }
  expect((await success({ ...atp, state: ' tx ' })).appliedFilters).toEqual({
    ...atp,
    state: 'TX',
    limit: 25,
    offset: 0,
  });
});

it('points to the workbook definition even when the selected table omits it', async () => {
  for (const measure of ['held', 'average_age', 'held_by_state'] as const) {
    const result = await success({ measure, limit: 1 });
    expect(result.notice).toContain('NOTES');
    expect(result.notice).toContain('Table 1, note 5');
  }
});

it('names each incompatible filter and offers recovery on both surfaces', async () => {
  init(true, false);
  for (const [input, field] of [
    [{ ...atp, fromYear: 2025 }, 'fromYear'],
    [{ ...atp, toYear: 2025 }, 'toYear'],
    [{ ...atp, state: 'ZZ' }, 'state'],
    [{ measure: 'issued', state: 'CA' }, 'state'],
    [{ measure: 'issued', certificate: 'flight_attendant' }, 'certificate'],
    [{ measure: 'held', fromYear: 2025, toYear: 2024 }, 'fromYear'],
    [{ measure: 'held', fromYear: 2015 }, 'fromYear'],
    [{ measure: 'average_age', toYear: 2026 }, 'toYear'],
    [{ ...atp, limit: 501 }, 'limit'],
    [{ ...atp, offset: 10001 }, 'offset'],
  ] as const) {
    const result = await runToolContract(getStatisticsTool, input);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      error: { data: { reason: 'invalid_filter', recovery: { hint: expect.any(String) } } },
    });
    expect(JSON.stringify(result.content)).toContain(field);
    expect(JSON.stringify(result.content)).toContain('invalid_filter');
  }
});
