/**
 * @fileoverview Enrich observed designators and suggest them for exact civil model names.
 * @module services/airmen/type-ratings
 */
import { airplanes, helicopters } from './aircraft-models.js';
import type { ReferenceEntry } from './contracts.js';
import { FAA_SOURCE_URL } from './reference.js';

/** Ignore the same two separators in normalized credential and reference lookups. */
export function foldDesignator(value: string): string {
  return value.replace(/[ -]/g, '');
}

/** Keep literal matches spanning the code and description, but fold the fields independently. */
export function matchesReference(entry: ReferenceEntry, filter: string): boolean {
  const description = entry.description?.toUpperCase() ?? '';
  const code = entry.code.toUpperCase();
  if (`${code} ${description}`.includes(filter)) return true;
  const key = foldDesignator(filter);
  return (
    key !== '' && (foldDesignator(code).includes(key) || foldDesignator(description).includes(key))
  );
}

const descriptions = new Map<string, { description: string; guidance: string }>();
const models = new Map<string, Map<string, string[]>>();
for (const [rows, guidance] of [
  [airplanes, 'FAA Order 8900.1, Figure 5-88, airplane table dated 2026-11-23.'],
  [
    helicopters,
    'FAA Order 8900.1, Figure 5-88, helicopter table dated 2026-08-26. Civil models only. A VFR-to-IFR modification requires separate FAA evaluation.',
  ],
] as const) {
  for (const [codes, holder, names, condition] of rows) {
    const qualifier = condition ? `${holder} (${condition})` : holder;
    for (const code of codes.split(', ')) {
      const previous = descriptions.get(code);
      const row = `${holder} — ${names}${condition ? ` (${condition})` : ''}`;
      descriptions.set(code, {
        description: previous ? `${previous.description}\n${row}` : row,
        guidance,
      });
      for (const name of names.split(', ')) {
        // The FAA names series roots but does not enumerate every variant.
        const keys = name.endsWith(' Series') ? [name, name.slice(0, -' Series'.length)] : [name];
        for (const key of keys) {
          const folded = foldDesignator(key.toUpperCase());
          const byCode = models.get(folded) ?? new Map<string, string[]>();
          const details = byCode.get(code) ?? [];
          details.push(qualifier);
          byCode.set(code, details);
          models.set(folded, byCode);
        }
      }
    }
  }
}

/** Only snapshot codes enter the reference, even when a newer FAA table lists more types. */
export function typeRatingEntry(code: string): ReferenceEntry {
  const details = descriptions.get(code);
  const sourceUrls = [FAA_SOURCE_URL];
  if (details) sourceUrls.push('https://registry.faa.gov/TypeRatings/');
  return { code, ...details, sourceUrls };
}

/** Recovery only. Never apply a model as a credential or suggest absent designators. */
export function modelSuggestions(key: string, observed: { code: string }[]): string | undefined {
  const byCode = models.get(key);
  if (!byCode) return;
  const choices: string[] = [];
  for (const { code } of observed) {
    const details = byCode.get(code);
    if (details) choices.push(`${code} — ${details.join(' / ')}`);
  }
  if (choices.length)
    return `Matching civil model designators: ${choices.join('; ')}. Check the aircraft and applicable conditions before retrying.`;
  return undefined;
}
