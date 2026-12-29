/**
 * @fileoverview Page official annual FAA observations independently of any releasable mirror.
 * @module services/airmen/airmen-statistics
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import { validationError } from '@cyanheads/mcp-ts-core/errors';
import type { ServerConfig } from '../../config/server-config.js';
import { pageEnrichment, paging } from './airmen-registry-service.js';
import { STATE_CODES } from './reference.js';
import { type certificates, statisticsTables, statisticsUrl } from './statistics-data.js';

/** Independent FAA measures. Each selects a defined set of source tables. */
export const measures = ['held', 'held_by_state', 'issued', 'average_age'] as const;
type Measure = (typeof measures)[number];
const tablesByMeasure: Record<Measure, number[]> = {
  held: [1],
  held_by_state: [5, 14],
  issued: [17],
  average_age: [13],
};
interface StatisticsInput {
  certificate?: (typeof certificates)[number];
  fromYear?: number;
  limit?: number;
  measure: Measure;
  offset?: number;
  state?: string;
  toYear?: number;
}

function invalid(message: string): never {
  throw validationError(message, { reason: 'invalid_filter', retryable: false });
}

/** Query in FAA table, reporting period, area and category order. Totals are independent source cells. */
export function getStatistics(input: StatisticsInput, config: ServerConfig, ctx: Context) {
  ctx.signal.throwIfAborted();
  const { measure, certificate, fromYear, toYear } = input;
  const page = paging({ ...input, limit: input.limit ?? 25 }, config);
  const { limit, offset } = page.values;
  const { state: rawState, ...filters } = input;
  const state = rawState?.trim().toUpperCase();
  if (state && measure !== 'held_by_state')
    invalid('state requires measure held_by_state. Omit state for annual series.');
  if (state && !STATE_CODES.has(state))
    invalid('Use a two-letter USPS code for state, such as WA.');
  if (measure === 'held_by_state' && (fromYear !== undefined || toYear !== undefined))
    invalid(
      'Omit fromYear and toYear for held_by_state. The workbook publishes one year of areas.',
    );
  if (fromYear !== undefined && toYear !== undefined && fromYear > toYear)
    invalid('fromYear must be less than or equal to toYear.');

  const source = statisticsTables.filter((t) => tablesByMeasure[measure].includes(t.table));
  const tables = source.filter(
    (t) => !certificate || t.categories.some(([key]) => key === certificate),
  );
  const first = tables[0];
  if (!first) {
    const choices = source.flatMap((t) => t.categories.map(([key]) => key));
    invalid(`For measure ${measure}, omit certificate or select one of ${choices.join(', ')}.`);
  }
  const years = first.rows.map(([year]) => year);
  for (const [field, year] of Object.entries({ fromYear, toYear })) {
    if (year !== undefined && !years.includes(year))
      invalid(`${field} must be in ${Math.min(...years)}–${Math.max(...years)} for ${measure}.`);
  }
  const rows = [];
  let total = 0;
  for (const { table, categories, rows: observations } of tables) {
    for (const [year, area, code, values] of observations) {
      if (fromYear !== undefined && year < fromYear) continue;
      if (toYear !== undefined && year > toYear) continue;
      if (state && (state === 'AK' ? area !== 'Alaskan Region--Total' : code !== state)) continue;
      for (const [index, [key, label, group]] of categories.entries()) {
        if (certificate && certificate !== key) continue;
        total++;
        if (total <= offset || rows.length >= limit) continue;
        const value = values[index];
        if (value === undefined) throw new Error(`Missing FAA Table ${table} value for ${key}.`);
        rows.push({
          table,
          year,
          period: measure === 'issued' ? String(year) : `${year}-12-31`,
          certificate: key,
          label,
          group,
          ...(area && { area }),
          ...(code && { state: code }),
          unit: measure === 'average_age' ? ('years' as const) : ('count' as const),
          value,
        });
      }
    }
  }
  const notice = [
    'FAA annual statistics use different dates and definitions from the releasable snapshot. Do not derive coverage percentages or add overlapping totals.',
    measure === 'issued'
      ? 'Calendar-year original issuances exclude additional certificates.'
      : 'The workbook’s NOTES sheet defines active airplane pilots as holders of both an airman certificate and a valid medical certificate. Table 1, note 5 explains how the FAA counts glider pilots without a current medical.',
    measure === 'held'
      ? 'Private, Commercial and Airline Transport are in the Airplane group. Use held_by_state without state for Table 5 all-category totals.'
      : '',
    tables.some((t) => t.table === 14)
      ? 'Table 14 counts dispatcher, mechanic, repairman, parachute rigger and ground instructor ratings issued to date for holders under 70.'
      : '',
    measure === 'held_by_state' && (!state || state === 'AK')
      ? 'The FAA publishes only an Alaskan Region total, with no separate Alaska state row. AK selects that regional total.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    data: {
      measure,
      rows,
      sourceUrl: statisticsUrl,
      tables: tables.map(({ table, footnotes }) => ({ table, footnotes: [...footnotes] })),
    },
    enrichment: pageEnrichment(
      rows.length,
      total,
      page,
      {
        provenance: null,
        piiRedacted: config.redactPii,
        notice,
        appliedFilters: { ...filters, ...page.values, ...(state && { state }) },
      },
      'No observation was published for these filters.',
      'faa_airmen_get_statistics',
      ctx,
    ),
  };
}
