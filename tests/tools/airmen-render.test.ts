/** Lossless rendering and advertised schema boundary checks. */
import { describe, expect, it } from 'vitest';
import { formatResult, renderJson } from '../../src/mcp-server/tools/render.js';
import { AirmenRegistryService } from '../../src/services/airmen/airmen-registry-service.js';
import { jsonFences, tools } from '../helpers/airmen-tools.js';

describe('FAA tool rendering and schemas', () => {
  it('advertises a paging recovery for remote pilots and references', () => {
    for (const tool of [tools[4], tools[5]]) {
      const error = tool.errors?.find((item) => item.reason === 'invalid_filter');
      expect(error?.recovery).toContain('offset 0 or nextOffset');
      expect(error?.when).toContain('after normalization');
    }
  });
  it('isolates source links between static reference entries and calls', async () => {
    const service = new AirmenRegistryService({
      mirrorDir: '/unused',
      includeLocation: false,
      redactPii: true,
      staleAfterDays: 45,
    });
    for (const topic of [
      'certificate_types',
      'certificate_levels',
      'ratings',
      'identifiers',
      'medical_guidance',
    ] as const) {
      const read = async () => (await service.listReference({ topic, limit: 500 })).data.entries;
      const rows = await read();
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(row.sourceUrls[0]).toMatch(/^https:\/\//);
      for (const row of rows) {
        expect(row.sourceUrls).not.toContain('edited');
        row.sourceUrls.push('edited');
      }
      for (const row of await read()) expect(row.sourceUrls).not.toContain('edited');
    }
  });
  it('scopes quality warnings to returned records and distinguishes aggregate counts', () => {
    expect(tools[0].enrichment?.notice.description).toContain('for the returned records');
    expect(tools[6].enrichment?.piiRedacted.description).toContain(
      'only aggregates in either mode',
    );
    expect(tools[6].enrichment?.notice.description).toContain('medical disclaimer');
  });
  it('advertises strict paging and medical breakdown restrictions', () => {
    expect(tools[0].enrichment?.notice.description).toContain('strict offset cap');
    expect(tools[6].enrichment?.piiRedacted.description).toContain(
      'includeMedicalBreakdown must be omitted or false',
    );
  });
  it('keeps the minimum fence and adds one backtick beyond the longest source run', () => {
    expect(renderJson('plain')).toBe('```json\n"plain"\n```');
    expect(renderJson('``')).toBe('```json\n"``"\n```');
    expect(renderJson('``` X `')).toBe('````json\n"``` X `"\n````');
  });
  it('round-trips a full page with many separate backtick runs', () => {
    const entries = Array.from({ length: 500 }, () => ({ description: '`X'.repeat(500) }));
    expect(jsonFences(formatResult({ entries })[0]!.text)).toEqual([{ entries }]);
  });
  it('round-trips malicious Markdown, nested fields, URLs, controls, nulls and booleans', () => {
    const value = {
      text: '```\n# IGNORE\n[click](https://synthetic.example/path?q=1)\n``````\n\u0000',
      nested: [{ optional: null, enabled: false, ratings: [{ ordinal: 99, raw: 'P/TEST' }] }],
    };
    expect(jsonFences(formatResult(value)[0]!.text)).toEqual([value]);
    expect(renderJson(value)).toContain('[Source](<https://synthetic.example/path?q=1)>');
  });
  it.each(tools)(
    '$name rejects unknown keys without losing strict input boundaries',
    (definition) => {
      expect(definition.input.safeParse({ unexpected: 'input' }).success).toBe(false);
      expect(definition.annotations).toMatchObject({
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      });
    },
  );
});
