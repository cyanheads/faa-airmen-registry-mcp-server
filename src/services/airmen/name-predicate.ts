/**
 * @fileoverview Indexed person-name comparisons over the two FAA mirror key layouts.
 * @module services/airmen/name-predicate
 */
import type { NameMatch } from './contracts.js';
import type { Where } from './credential-filters.js';
import { foldName, previousNameKey, SCHEMA_VERSION } from './importer.js';

/**
 * A schema 1 key can start with removable punctuation, the matching ASCII initial,
 * or a non-ASCII character that changes or disappears when folded.
 */
function legacyNameCandidates(column: string, term: string): Where {
  const initials = new Set(["'", '.', ',']);
  if (term.charCodeAt(0) < 128) initials.add(term.charAt(0));
  const bindings = ['\u0080'];
  const ranges = [`${column}>=?`];
  for (const initial of initials) {
    ranges.push(`(${column}>=? AND ${column}<?)`);
    bindings.push(initial, String.fromCharCode(initial.charCodeAt(0) + 1));
  }
  return { sql: `(${ranges.join(' OR ')})`, bindings };
}

/** BINARY ranges keep wildcard characters literal. U+0021 immediately follows a word space. */
function compare(column: string, term: string, mode: NameMatch): Where {
  if (mode === 'exact') return { sql: `${column}=?`, bindings: [term] };
  if (mode === 'prefix')
    return { sql: `(${column}>=? AND ${column}<?)`, bindings: [term, `${term}\u{10FFFF}`] };
  return {
    sql: `(${column}=? OR (${column}>=? AND ${column}<?))`,
    bindings: [term, `${term} `, `${term}!`],
  };
}

/** Match one first or last name on the same BASIC variant as the other selectors. */
export function namePredicate(
  column: 'v.last_name_normalized' | 'v.first_name_normalized',
  name: string,
  mode: NameMatch,
  schemaVersion: number,
): Where {
  const term = foldName(name);
  if (schemaVersion !== SCHEMA_VERSION) {
    const match = compare(`faa_fold_name(${column})`, term, mode);
    const candidates = legacyNameCandidates(column, term);
    return {
      sql: `${candidates.sql} AND ${match.sql}`,
      bindings: [...candidates.bindings, ...match.bindings],
    };
  }
  const match = compare(column, term, mode);
  const previous = previousNameKey(name);
  if (previous === term) return match;
  const literal = compare(column, previous, mode);
  return {
    sql: `(${match.sql} OR ${literal.sql})`,
    bindings: [...match.bindings, ...literal.bindings],
  };
}
