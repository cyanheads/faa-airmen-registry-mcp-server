/**
 * @fileoverview Offline annual FAA statistics, separate from snapshot counts.
 * @module mcp-server/tools/definitions/get-statistics.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { getAirmenRegistryService } from '@/services/airmen/airmen-registry-service.js';
import { getStatistics, measures } from '@/services/airmen/airmen-statistics.js';
import { certificates } from '@/services/airmen/statistics-data.js';
import { formatResult, listTrailer } from '../render.js';
import { definedInput, listEnrichment, pagingInput } from '../schemas.js';

const table = z.number().int().describe('FAA workbook table number.');
const measure = z
  .enum(measures)
  .describe(
    'held for year-end holdings or issued for original issuances (2016–2025), average_age for active pilot ages (2001–2025), or held_by_state for 2025 geography and all-category totals.',
  );

/** Read individual published observations, including totals, without opening a mirror. */
export const getStatisticsTool = tool('faa_airmen_get_statistics', {
  description:
    'Read published U.S. Civil Airmen Statistics offline without a mirror. Use held_by_state without state for Table 5 all-category private, commercial and airline transport totals. Total includes outside the U.S. and differs from United States--Total. The held series groups these categories under Airplane. Use faa_airmen_count_airmen for distinct people matching registry filters in a releasable snapshot.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  input: z
    .object({
      measure,
      certificate: z
        .enum(certificates)
        .optional()
        .describe(
          'Statistics category such as airline_transport. Omit to list all categories for the measure. Registry letters do not apply.',
        ),
      state: z
        .string()
        .optional()
        .describe(
          'Two-letter USPS code for held_by_state only. AK selects the published Alaskan Region total. Omit for all areas including totals.',
        ),
      fromYear: z
        .number()
        .int()
        .optional()
        .describe('First year inclusive, within the selected series. Omit for held_by_state.'),
      toYear: z
        .number()
        .int()
        .optional()
        .describe('Last year inclusive, within the selected series. Omit for held_by_state.'),
      limit: pagingInput.limit
        .unwrap()
        .default(25)
        .describe(
          'Observations per page, default 25. Above 500, reduced to 500 with a notice or rejected in strict mode.',
        ),
      offset: pagingInput.offset.describe(
        'Zero-based offset, default 0. Follow nextOffset. Strict mode caps offset at 10000.',
      ),
    })
    .strict(),
  output: z.object({
    measure,
    sourceUrl: z.string().describe('FAA annual workbook URL.'),
    tables: z
      .array(
        z
          .object({
            table,
            footnotes: z
              .array(z.string().describe('Published note line.'))
              .describe('Table notes in source order.'),
          })
          .describe('Source table and interpretation.'),
      )
      .describe('Tables matching the filters, including on empty pages.'),
    rows: z
      .array(
        z
          .object({
            table,
            year: z.number().int().describe('Reporting year.'),
            period: z
              .string()
              .describe('As-of date YYYY-MM-DD or calendar year YYYY for issuances.'),
            certificate: z.enum(certificates).describe('Reusable statistics selector.'),
            label: z.string().describe('Published category label without footnote markers.'),
            group: z
              .string()
              .describe('Category group, including the Airplane subset where applicable.'),
            area: z
              .string()
              .optional()
              .describe('FAA area label, preserving totals and subtotals.'),
            state: z
              .string()
              .optional()
              .describe('USPS code for an individual area, omitted for totals.'),
            unit: z.enum(['years', 'count']).describe('Years of age or published category count.'),
            value: z
              .union([
                z.number().describe('Published observation.'),
                z.literal('N/Ap').describe('Not applicable.'),
              ])
              .describe('Published number or explicit N/Ap.'),
          })
          .describe('One FAA table cell.'),
      )
      .describe(
        'Observations in table order, newest year first, then area and category in workbook order.',
      ),
  }),
  enrichment: {
    ...listEnrichment,
    provenance: listEnrichment.provenance.describe(
      'Null for statistics. Cite sourceUrl, table and period instead.',
    ),
    notice: z.string().describe('FAA definitions, interpretation limits and paging guidance.'),
    returnedCount: z.number().int().describe('Number of observations on this page.'),
  },
  enrichmentTrailer: listTrailer,
  errors: [
    {
      reason: 'invalid_filter',
      code: JsonRpcErrorCode.ValidationError,
      when: 'An incompatible category, state, year range or paging value was requested.',
      recovery:
        'Correct the named field or omit the filter. Use state only with held_by_state and years only with annual series.',
      retryable: false,
      thrownBy: 'service',
    },
  ],
  handler(input, ctx) {
    const result = getStatistics(definedInput(input), getAirmenRegistryService().config, ctx);
    ctx.enrich(result.enrichment);
    return result.data;
  },
  format: formatResult,
});
