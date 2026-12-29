/**
 * @fileoverview Resolve credential filters against one snapshot and build same-certificate predicates.
 * @module services/airmen/credential-filters
 */
import { validationError } from '@cyanheads/mcp-ts-core/errors';
import { instructorAlternatives, isDocumentedCode, slotLevels } from './reference.js';
import { foldDesignator, modelSuggestions } from './type-ratings.js';
import type { SnapshotDatabase } from './types.js';

/** A bare code matches any slot level. A qualified code matches only its slot level. */
export interface CodeFilter {
  code: string;
  level?: string;
}

/** A bound SQL predicate. */
export interface Where {
  bindings: string[];
  sql: string;
}

/** The semantic result after syntax validation and snapshot vocabulary resolution. */
interface Credentials {
  level?: string;
  ratings?: CodeFilter[];
  typeRatings?: CodeFilter[];
  types: string[];
}

/** The normalized value echoed to the client. */
export function codeLabel({ code, level }: CodeFilter): string {
  return level === undefined ? code : `${level}/${code}`;
}

function reject(message: string, hint: string): never {
  throw validationError(message, {
    reason: 'invalid_filter',
    retryable: false,
    recovery: { hint },
  });
}

const designatorRoute =
  'Call faa_airmen_list_reference with topic type_ratings and send a listed designator, bare or as level/designator.';

function checkSlot(
  db: SnapshotDatabase,
  field: keyof typeof slotLevels,
  { code, level }: CodeFilter,
) {
  const documented = slotLevels[field];
  if (!level || documented.has(level)) return;
  const kind = field === 'ratingCodes' ? 'rating' : 'type_rating';
  if (
    !db
      .prepare('SELECT 1 FROM ratings WHERE kind=? AND code=? AND level_code=? LIMIT 1')
      .get(kind, code, level)
  )
    reject(
      `The ${field} level is neither documented nor observed for this code.`,
      `Retry ${field} with the bare code to match any level, or use a documented level: ${[...documented].join(', ')}.`,
    );
}

/** Resolve semantic vocabulary on the same database lease that runs the search. */
export function resolveCredentials(
  db: SnapshotDatabase,
  credentials: Credentials,
  instructorRetry?: string,
): Credentials {
  const { types, level, ratings = [], typeRatings = [] } = credentials;
  for (const type of types) {
    if (
      !isDocumentedCode(type, 'type') &&
      !db.prepare('SELECT 1 FROM certificates WHERE type=? LIMIT 1').get(type)
    )
      reject(
        'certificateType is neither documented nor observed in this snapshot.',
        'Call faa_airmen_list_reference with topic certificate_types and send a listed code or description, or omit certificateType together with any certificateLevel.',
      );
    if (
      level &&
      !isDocumentedCode(level, 'level', type) &&
      !db.prepare('SELECT 1 FROM certificates WHERE type=? AND level=? LIMIT 1').get(type, level)
    )
      reject(
        'certificateLevel is neither documented nor observed for this certificateType.',
        'Call faa_airmen_list_reference with topic certificate_levels and send a level letter listed for the certificateType, or omit certificateLevel.',
      );
  }
  const undocumented = ratings
    .map(({ code }) => code)
    .filter((code) => !isDocumentedCode(code, 'rating'));
  if (undocumented.length) {
    const observed = db.prepare("SELECT 1 FROM ratings WHERE kind='rating' AND code=? LIMIT 1");
    const unknown = undocumented.filter((code) => !observed.get(code));
    if (unknown.length) {
      const alternatives = instructorAlternatives(unknown, instructorRetry);
      reject(
        'One or more ratingCodes are neither documented nor observed in this snapshot.',
        `Call faa_airmen_list_reference with topic ratings and send listed codes, bare or as level/code such as F/INSTA.${alternatives ? ` ${alternatives}` : ''}`,
      );
    }
  }
  for (const rating of ratings) checkSlot(db, 'ratingCodes', rating);
  if (!typeRatings.length) return credentials;

  const exact = db.prepare("SELECT 1 FROM ratings WHERE kind='type_rating' AND code=? LIMIT 1");
  let designators: { code: string }[] | undefined;
  const resolved = new Map<string, CodeFilter>();
  for (const filter of typeRatings) {
    let code = filter.code;
    if (!exact.get(code)) {
      designators ??= db
        .prepare<{ code: string }>(
          "SELECT DISTINCT code FROM ratings WHERE kind='type_rating' ORDER BY code",
        )
        .all();
      const key = foldDesignator(code);
      const matches = designators.filter((entry) => foldDesignator(entry.code) === key);
      if (matches.length > 1)
        reject(
          'One or more typeRatings are ambiguous in this snapshot.',
          `${designatorRoute} Exact choices are ${matches.map((entry) => entry.code).join(', ')}.`,
        );
      const match = matches[0];
      if (!match) {
        const suggestions = modelSuggestions(key, designators);
        reject(
          'One or more typeRatings are absent from this snapshot.',
          suggestions ? `${designatorRoute} ${suggestions}` : designatorRoute,
        );
      }
      code = match.code;
    }
    const canonical = { ...filter, code };
    checkSlot(db, 'typeRatings', canonical);
    resolved.set(codeLabel(canonical), canonical);
  }
  return { ...credentials, typeRatings: [...resolved.values()] };
}

/** Every predicate refers to the same certificate c and its own rating slots. */
export function certificateWhere(
  types: string[],
  { level, ratings = [], typeRatings = [] }: Omit<Credentials, 'types'> = {},
): Where {
  const bindings = [...types];
  const clauses = types.length ? [`c.type IN (${types.map(() => '?').join(',')})`] : [];
  if (level) {
    clauses.push('c.level=?');
    bindings.push(level);
  }
  for (const [kind, filters] of [
    ['rating', ratings],
    ['type_rating', typeRatings],
  ] as const)
    for (const { code, level: slotLevel } of filters) {
      clauses.push(
        `EXISTS(SELECT 1 FROM ratings r WHERE r.record_id=c.record_id AND r.kind='${kind}' AND r.code=?${slotLevel === undefined ? '' : ' AND r.level_code=?'})`,
      );
      bindings.push(code, ...(slotLevel === undefined ? [] : [slotLevel]));
    }
  return { sql: clauses.join(' AND '), bindings };
}
