/**
 * @fileoverview Exact geography counts over the local releasable FAA snapshot.
 * @module mcp-server/tools/definitions/count-airmen.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { getAirmenRegistryService } from '@/services/airmen/airmen-registry-service.js';
import { GEOGRAPHIES } from '@/services/airmen/contracts.js';
import { formatResult, singleTrailer } from '../render.js';
import {
  credentialInput,
  definedInput,
  medicalRecordSchema,
  nameInput,
  singleEnrichment,
} from '../schemas.js';

/** Count distinct airmen without submitting an identity or receiving personal records. */
export const countAirmenTool = tool('faa_airmen_count_airmen', {
  description:
    'Count distinct airmen in the local releasable FAA snapshot by primary address state, FAA region, or country. Filter by state or credentials that all match one certificate. Both redaction modes include a separate count for missing geography. The file holds only active certificates and omits airmen who withhold their address. For published annual totals across the FAA population, use faa_airmen_get_statistics.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  input: z
    .object({
      groupBy: z
        .enum(GEOGRAPHIES)
        .describe(
          'Group by primary USPS state code, stored FAA region or country. Country keeps the FAA text, including historical names and abbreviations.',
        ),
      state: nameInput.state.describe(
        'Filter by primary USPS state, territory, freely associated state, or military code. Foreign provinces do not match.',
      ),
      includeMedicalBreakdown: z
        .boolean()
        .optional()
        .describe(
          'With personal-data redaction off, request counts by reported medical class and presence of medical and BasicMed dates. Defaults to false. These counts do not establish medical fitness or validity.',
        ),
      ...credentialInput,
    })
    .strict(),
  output: z.object({
    groupBy: z.enum(GEOGRAPHIES).describe('Geography axis of this result.'),
    groups: z
      .array(
        z
          .object({
            code: z
              .string()
              .describe('USPS state code, FAA region code or country text as recorded.'),
            count: z
              .number()
              .int()
              .nonnegative()
              .describe('Number of distinct airmen in the group.'),
          })
          .describe('One geography group with at least one matching airman.'),
      )
      .describe('All populated groups sorted by code.'),
    medicalBreakdown: z
      .array(
        z
          .object({
            code: z
              .string()
              .nullable()
              .describe(
                'State code, region code or country text, or null for noState, noRegion or noCountry.',
              ),
            medicalClass: medicalRecordSchema.shape.medicalClass,
            medicalDate: z.boolean().describe('A medical date is reported.'),
            medicalExpireDate: z.boolean().describe('A medical expiry date is reported.'),
            basicMedCourseDate: z.boolean().describe('A BasicMed course date is reported.'),
            basicMedCmecDate: z.boolean().describe('A BasicMed examination date is reported.'),
            count: z.number().int().positive().describe('Distinct airmen with this combination.'),
          })
          .describe('One reported combination in a geography group.'),
      )
      .optional()
      .describe(
        'Populated combinations when requested. Each airman contributes one record, preferring pilot records then the lowest stored tuple. No record means no class and all flags false.',
      ),
    totalCount: z
      .number()
      .int()
      .nonnegative()
      .describe('Sum of the groups and the missing-geography count.'),
    noState: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe('Airmen with blank or non-USPS primary geography. Present when grouping by state.'),
    noRegion: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe('Airmen with a blank primary FAA region. Present when grouping by region.'),
    noCountry: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe('Airmen with a blank primary country. Present when grouping by country.'),
  }),
  enrichment: {
    ...singleEnrichment,
    notice: z
      .string()
      .describe(
        'Snapshot limitations, absence guidance, operational notices, and the medical disclaimer when a breakdown is requested.',
      ),
    piiRedacted: z
      .boolean()
      .describe(
        'Whether operator personal-data redaction is enabled. This tool returns only aggregates in either mode. When true, only geography totals are available and includeMedicalBreakdown must be omitted or false.',
      ),
  },
  enrichmentTrailer: singleTrailer,
  errors: [
    {
      reason: 'pii_redacted',
      code: JsonRpcErrorCode.Forbidden,
      when: 'Personal-data redaction is on and includeMedicalBreakdown is true.',
      recovery: 'Retry without includeMedicalBreakdown for geography totals only.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'invalid_filter',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Unknown or ambiguous credential or rating slot level, invalid state, or malformed filter.',
      recovery:
        'Correct the named filter using the appropriate faa_airmen_list_reference topic for credentials or a two-letter USPS code for state.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'mirror_missing',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'No complete published mirror generation is available.',
      recovery:
        'Call faa_airmen_list_reference with topic mirror_status for initialization instructions and ask the operator to initialize the mirror.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'mirror_unavailable',
      code: JsonRpcErrorCode.DatabaseError,
      when: 'Published generation is corrupt, missing, incompatible, or unreadable.',
      recovery:
        'Call faa_airmen_list_reference with topic mirror_status and ask the operator to verify or rebuild the mirror.',
      retryable: true,
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const result = await getAirmenRegistryService().countAirmen(definedInput(input), ctx);
    ctx.enrich(result.enrichment);
    return result.data;
  },
  format: formatResult,
});
