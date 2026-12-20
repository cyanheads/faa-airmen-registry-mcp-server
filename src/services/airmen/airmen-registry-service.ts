/**
 * @fileoverview Normalized, privacy-gated offline queries over one immutable FAA generation.
 * @module services/airmen/airmen-registry-service
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import {
  databaseError,
  forbidden,
  McpError,
  serviceUnavailable,
  validationError,
} from '@cyanheads/mcp-ts-core/errors';
import { createCounter } from '@cyanheads/mcp-ts-core/utils';
import type { ServerConfig } from '../../config/server-config.js';
import { AirmenMirror, type MirrorDependencies } from './airmen-mirror.js';
import {
  type Airman,
  type AppliedFilters,
  type CallProvenance,
  type Certificate,
  type CertificateMatch,
  type Code,
  type CountData,
  type CountInput,
  type CredentialInput,
  type Identity,
  type IdentityInput,
  type InstructorInput,
  type InstructorMatch,
  type ListEnrichment,
  type MedicalCohort,
  type MedicalData,
  type MedicalRecord,
  NAME_MATCHES,
  type NameInput,
  type NameMatch,
  type Paging,
  type QueryResult,
  type Rating,
  type RatingsData,
  REFERENCE_TOPICS,
  type ReferenceData,
  type ReferenceInput,
  type ReferenceTopic,
  type RemotePilotMatch,
  type SingleEnrichment,
  type VerifyInput,
} from './contracts.js';
import {
  type CodeFilter,
  certificateWhere,
  codeLabel,
  resolveCredentials,
  type Where,
} from './credential-filters.js';
import {
  foldName,
  isMalformedSlot,
  MONTH_DAY_YEAR,
  MONTH_YEAR,
  NAME_PUNCTUATION,
  normalizeName,
  SCHEMA_VERSION,
  UNIQUE_ID,
  YEAR_MONTH_DAY,
} from './importer.js';
import { MirrorError } from './mirror-error.js';
import {
  certificateTypeFor,
  describeCode,
  FAA_SOURCE_URL,
  instructorAlternatives,
  NON_STATE_CODES,
  obsoleteRating,
  STATE_CODES,
  slotLevels,
  staticReference,
  UNIQUE_ID_SOURCE,
} from './reference.js';
import type {
  Provenance,
  RefreshState,
  SnapshotDatabase,
  SnapshotLease,
  SourceFamily,
} from './types.js';

const limits =
  'Snapshot presence and absence do not determine current certification, operating privileges, training currency, medical fitness, or eligibility; address-withheld airmen are omitted.';
const medicalDisclaimer =
  'FAA medical fields are informational and are not authoritative evidence of medical certification, fitness, or eligibility to operate.';
const noPerson =
  'No person matched this snapshot; use faa_airmen_verify_certificate with mode name to discover candidate IDs.';
/** Name and location filters a person query can send. */
const identityFilters = ['lastName', 'firstName', 'state', 'city', 'zipCode'] as const;
const nameKeys = [...identityFilters, 'nameMatch'];
const identityKeys = ['mode', 'uniqueId', ...nameKeys];
const pageKeys = ['limit', 'offset'];
const maxLimit = 500;
const strictMaxOffset = 10000;
const pagingRelaxations = createCounter(
  'faa_airmen.paging.relaxations',
  'Applied paging relaxations by tool and rule',
  '{events}',
);
/** A rating code or type-rating designator. */
const codePart = /^[A-Z0-9 -]{1,30}$/;
/** One uppercase letter: a certificate type, a certificate level, or the level before a filter's slash. */
const singleLetter = /^[A-Z]$/;
type Row = Record<string, string | null>;
interface NormalizedName {
  city?: string;
  firstName?: string;
  lastName?: string;
  nameMatch: NameMatch;
  state?: string;
  zipCode?: string;
}
type Selector = { mode: 'id'; uniqueId: string } | ({ mode: 'name' } & NormalizedName);
type Reason = 'invalid_identity' | 'invalid_filter' | 'missing_search_filter';
/** Reject with a hint; in a name search the name gate will refuse, the hint also names that search. */
function fail(reason: Reason, message: string, hint?: string, serving?: Serving): never {
  const recovery = hint && serving?.refusesNames ? `${hint} ${namesToo}` : hint;
  throw validationError(message, {
    reason,
    retryable: false,
    ...(recovery && { recovery: { hint: recovery } }),
  });
}
const nameRule = (field: 'lastName' | 'firstName', source: string, optional: string) => ({
  reason: 'invalid_identity' as const,
  expected: 'at most 60 characters with no control or format characters',
  hint: `Retry with ${field} as written in the FAA ${source} field, at most 60 characters${optional}.`,
});
/** Each validated field's reason, expected form, and next step; never the rejected value. */
const fieldRules = {
  uniqueId: {
    reason: 'invalid_identity',
    expected: 'A or C plus seven digits, such as A9999999',
    hint: `Copy uniqueId from ${UNIQUE_ID_SOURCE}; it is not a certificate number.`,
  },
  lastName: nameRule('lastName', 'LAST NAME', ''),
  firstName: nameRule('firstName', 'FIRST NAME', ', or omit it'),
  state: {
    reason: 'invalid_filter',
    expected: 'a two-letter USPS state, territory, or military code',
    hint: `Send state as a two-letter USPS code: a state such as WA, or ${joined(NON_STATE_CODES, 'or')}; omit it otherwise, since airmen with foreign addresses carry no state.`,
  },
  groupBy: {
    reason: 'invalid_filter',
    expected: 'state or region',
    hint: 'Send groupBy as state or region to choose the geography axis.',
  },
  city: {
    reason: 'invalid_filter',
    expected: 'at most 60 characters with no control or format characters',
    hint: 'Retry with city as at most 60 characters, or omit it.',
  },
  zipCode: {
    reason: 'invalid_filter',
    expected: 'five digits or ZIP+4',
    hint: 'Send zipCode as 99999, 99999-1234, or 999991234, or omit it.',
  },
  nameMatch: {
    reason: 'invalid_filter',
    expected: 'words, exact, or prefix',
    hint: 'Send nameMatch words, exact, or prefix, or omit it for words.',
  },
  certificateType: {
    reason: 'invalid_filter',
    expected: 'one certificate type letter, a certificate_types description, or CFI',
    hint: 'Call faa_airmen_list_reference with topic certificate_types and send a listed code or description, or omit certificateType together with any certificateLevel.',
  },
  certificateLevel: {
    reason: 'invalid_filter',
    expected: 'one certificate level letter',
    hint: 'Call faa_airmen_list_reference with topic certificate_levels and send a level letter listed for the certificateType, or omit certificateLevel.',
  },
  ratingCodes: {
    reason: 'invalid_filter',
    expected: `1–11 codes, each 1–30 letters, digits, spaces, or hyphens, optionally prefixed by a level (${[...slotLevels.ratingCodes].join(', ')} or a letter observed for that rating) and a slash`,
    hint: 'Call faa_airmen_list_reference with topic ratings and send listed codes, bare or as level/code such as F/INSTA.',
  },
  typeRatings: {
    reason: 'invalid_filter',
    expected: `1–11 designators, each 1–30 letters, digits, spaces, or hyphens, optionally prefixed by a level (${[...slotLevels.typeRatings].join(', ')} or a letter observed for that designator) and a slash`,
    hint: 'Call faa_airmen_list_reference with topic type_ratings and send listed designators, bare or as level/designator such as A/B-737.',
  },
  instructorType: {
    reason: 'invalid_filter',
    expected: 'flight, ground, or both',
    hint: 'Send instructorType flight, ground, or both, or omit it for both.',
  },
  limit: {
    reason: 'invalid_filter',
    expected: 'a whole number of at least 1',
    hint: `Send a whole number from 1 to ${maxLimit} for limit.`,
  },
  offset: {
    reason: 'invalid_filter',
    expected: 'a nonnegative safe integer',
    hint: 'Start at offset 0 or follow nextOffset.',
  },
  topic: {
    reason: 'invalid_filter',
    expected: 'a listed reference topic',
    hint: `Send topic ${joined(REFERENCE_TOPICS, 'or')}.`,
  },
  filter: {
    reason: 'invalid_filter',
    expected: 'at most 80 characters with no control or format characters',
    hint: 'Retry with filter as at most 80 characters, or omit it.',
  },
} as const satisfies Record<string, { reason: Reason; expected: string; hint: string }>;
type Field = keyof typeof fieldRules;
/** What redaction narrows: a rejected field never offers back an omission or value redaction refuses. */
const redactedRules: Partial<Record<Field, { expected?: string; hint: string }>> = {
  firstName: { hint: nameRule('firstName', 'FIRST NAME', '').hint },
  nameMatch: {
    expected: 'words or exact',
    hint: 'Send nameMatch words or exact, or omit it for words.',
  },
};
/** Reject one field by name and the form the serving mode accepts. */
function invalid(field: Field, serving?: Serving, format?: string): never {
  const { reason, expected, hint } = {
    ...fieldRules[field],
    ...(serving?.redacted && redactedRules[field]),
  };
  fail(reason, `${field} must be ${format ?? expected}.`, hint, serving);
}
const idModeHint =
  'In mode id send uniqueId without name, location, or nameMatch fields; to search by name, use mode name without uniqueId.';
function keys(input: object, allowed: string[]) {
  if (Object.keys(input).some((key) => !allowed.includes(key)))
    fail(
      'invalid_filter',
      'The input carries a field this tool does not accept.',
      'Remove every field the tool input schema does not list.',
    );
}
/**
 * Trimmed, whitespace-collapsed, uppercased text. Blank is unset, by the same `trim()` test as
 * `nonblank()`, so a tab alone is unset too; a control or format character in a nonblank value fails.
 */
function text(
  value: string | undefined,
  field: Field,
  { max = 60, serving }: { max?: number; serving?: Serving } = {},
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') invalid(field, serving);
  const normalized = normalizeName(value);
  if (!normalized) return undefined;
  if (/[\p{Cc}\p{Cf}]/u.test(value) || normalized.length > max) invalid(field, serving);
  return normalized;
}
function nonblank(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}
function id(value: string | undefined) {
  const normalized = text(value, 'uniqueId');
  if (!normalized || !UNIQUE_ID.test(normalized)) invalid('uniqueId');
  return normalized;
}
/** Only effective values reach SQL and appliedFilters. */
function paging(input: Paging, config: ServerConfig, serving?: Serving) {
  const limit = input.limit ?? 10,
    offset = input.offset ?? 0;
  const strict = config.clampLimits === false;
  if (!Number.isSafeInteger(limit) || limit < 1) invalid('limit', serving);
  if (!Number.isSafeInteger(offset) || offset < 0) invalid('offset', serving);
  if (strict && limit > maxLimit) invalid('limit', serving, `at most ${maxLimit}`);
  if (strict && offset > strictMaxOffset)
    fail(
      'invalid_filter',
      `offset must be at most ${strictMaxOffset}.`,
      `Follow nextOffset, or narrow the filters to reach results beyond offset ${strictMaxOffset}.`,
      serving,
    );
  return { values: { limit: Math.min(limit, maxLimit), offset }, requestedLimit: limit, strict };
}
/** What responses show: city and ZIP only with location access on and redaction off. */
interface Serving {
  location: boolean;
  redacted: boolean;
  /** Set for one name search whose names the redaction gate will refuse; see `searchServing`. */
  refusesNames?: true;
}
const operatorOff = 'for a personal install, the operator can set FAA_AIRMEN_REDACT_PII=false';
/** The name search redaction allows, in the words its hints use. */
const bothNames = 'both lastName and firstName';
/** What a rejection raised before the name gate adds to its hint when the gate will refuse the call. */
const namesToo = `While personal-data redaction is on, a name search also needs ${bothNames}, with nameMatch words or exact.`;
/**
 * Under redaction, mark a name search missing a name or matching by prefix: the gate refuses it after
 * every other check, so each earlier rejection's retry must also carry both names.
 */
function searchServing(input: NameInput & { mode?: string }, serving: Serving): Serving {
  if (!serving.redacted || input.mode === 'id') return serving;
  const refused =
    !nonblank(input.lastName) || !nonblank(input.firstName) || input.nameMatch === 'prefix';
  return refused ? { ...serving, refusesNames: true } : serving;
}
/** The retry a redacted city or ZIP refusal names, per search shape. */
const locationRetry = {
  id: 'Retry in mode id without name, location, or nameMatch fields',
  name: `Retry in mode name without city or zipCode, with ${bothNames} and nameMatch words or exact, narrowing with state if needed`,
  instructors: `Retry without city or zipCode, with ${bothNames} and nameMatch words or exact, narrowing with state, instructorType, or ratingCodes if needed`,
};
const redactionNotice =
  'Personal-data redaction is on: city, ZIP, and medical fields are withheld, and name searches require both lastName and firstName.';
const locationDisabled = 'City and ZIP access is disabled by the operator.';
const personHint = `Retry with both lastName and firstName as the FAA record writes them, using nameMatch words or exact, or use mode id with a uniqueId; ${operatorOff} to allow partial-name and prefix searches.`;
const instructorHint = `Retry faa_airmen_search_instructors with both lastName and firstName as the FAA record writes them, using nameMatch words or exact, plus any state, instructorType, or ratingCodes; ${operatorOff} to allow searches by state, rating, or partial name.`;
/** Reject what redaction forbids, naming the fields and the setting, never a value. */
function redactionRefusal(problem: string, hint: string): never {
  throw forbidden(`${problem} while personal-data redaction (FAA_AIRMEN_REDACT_PII) is on.`, {
    reason: 'pii_redacted',
    retryable: false,
    recovery: { hint },
  });
}
/**
 * Nonblank city or ZIP fails before any other check or mirror access: redaction forbids it, and so
 * does disabled location access. Under redaction the hint names the whole retry the search allows.
 */
function locationGate(input: NameInput, serving: Serving, redactedRetry: string) {
  const sent = (['city', 'zipCode'] as const).filter((field) => nonblank(input[field]));
  if (!sent.length) return;
  if (serving.redacted)
    redactionRefusal(
      `${joined(sent, 'and')} ${sent.length > 1 ? 'are' : 'is'} unavailable`,
      `${redactedRetry}; ${operatorOff}, and city and ZIP filters also need FAA_AIRMEN_INCLUDE_LOCATION=true.`,
    );
  if (!serving.location)
    throw forbidden(locationDisabled, {
      reason: 'location_access_disabled',
      retryable: false,
    });
}
/**
 * Under redaction a name search names one whole person: both names, matched by words or exact. It
 * runs after every other check, so input invalid in both modes keeps its own reason.
 */
function nameGate(name: NormalizedName, serving: Serving, hint: string) {
  if (!serving.redacted) return;
  const missing = (['lastName', 'firstName'] as const).filter((field) => !name[field]);
  const problems = [
    ...(missing.length
      ? [`${joined(missing, 'and')} ${missing.length > 1 ? 'are' : 'is'} required`]
      : []),
    ...(name.nameMatch === 'prefix' ? ['nameMatch must be words or exact'] : []),
  ];
  if (problems.length) redactionRefusal(problems.join(' and '), hint);
}
/** A code outside the USPS set cannot be a state selector. */
function stateCode(value: string | undefined, serving?: Serving): string | undefined {
  const state = text(value, 'state', { ...(serving && { serving }) });
  if (state && !STATE_CODES.has(state)) invalid('state', serving);
  return state;
}
/** Name and location field formats; the caller runs the location gate first. */
function names(input: NameInput, serving: Serving): NormalizedName {
  const lastName = text(input.lastName, 'lastName', { serving }),
    firstName = text(input.firstName, 'firstName', { serving });
  for (const [field, term] of [
    ['lastName', lastName],
    ['firstName', firstName],
  ] as const) {
    if (term && !foldName(term))
      invalid(field, serving, 'nonempty after removing periods and apostrophes');
  }
  const state = stateCode(input.state, serving),
    city = text(input.city, 'city', { serving }),
    rawZip = text(input.zipCode, 'zipCode', { serving });
  if (rawZip && !/^\d{5}(?:-?\d{4})?$/.test(rawZip)) invalid('zipCode', serving);
  const zipCode = rawZip?.length === 9 ? `${rawZip.slice(0, 5)}-${rawZip.slice(5)}` : rawZip;
  const nameMatch = input.nameMatch ?? 'words';
  if (!NAME_MATCHES.includes(nameMatch)) invalid('nameMatch', serving);
  return {
    ...(lastName && { lastName }),
    ...(firstName && { firstName }),
    ...(state && { state }),
    ...(city && { city }),
    ...(zipCode && { zipCode }),
    nameMatch,
  };
}
/** Location gate, then the mode combination, then field formats; hints name the search redaction allows. */
function selector(input: IdentityInput, serving: Serving): Selector {
  locationGate(input, serving, input.mode === 'id' ? locationRetry.id : locationRetry.name);
  const fullName = serving.redacted ? bothNames : undefined;
  if (input.mode === 'id') {
    const forbidden =
      identityFilters.find((key) => nonblank(input[key])) ??
      (input.nameMatch !== undefined ? 'nameMatch' : undefined);
    if (forbidden) fail('invalid_identity', `mode id forbids ${forbidden}.`, idModeHint);
    if (!nonblank(input.uniqueId))
      fail(
        'invalid_identity',
        'mode id requires uniqueId.',
        `Send the uniqueId from ${UNIQUE_ID_SOURCE}, or search with mode name and ${fullName ?? 'lastName'}.`,
      );
    names(input, serving);
    return { mode: 'id', uniqueId: id(input.uniqueId) };
  }
  if (input.mode !== 'name')
    fail(
      'invalid_identity',
      'mode must be id or name.',
      `Send mode id with a uniqueId, or mode name with ${fullName ?? 'a lastName'}.`,
    );
  if (nonblank(input.uniqueId))
    fail(
      'invalid_identity',
      'mode name forbids uniqueId.',
      'In mode name omit uniqueId; to read one ID, use mode id with uniqueId alone.',
      serving,
    );
  if (!nonblank(input.lastName))
    fail(
      'invalid_identity',
      'mode name requires lastName.',
      `In mode name send ${fullName ?? 'a nonblank lastName'}, or use mode id with a uniqueId.`,
    );
  return { mode: 'name', ...names(input, serving) };
}
function typeCode(value: string | undefined, serving: Serving): string | undefined {
  const normalized = text(value, 'certificateType', { serving });
  if (!normalized) return undefined;
  const code = normalized === 'CFI' ? 'F' : (certificateTypeFor(normalized) ?? normalized);
  if (!singleLetter.test(code)) invalid('certificateType', serving);
  return code;
}
/** One level letter; levels are defined per certificate type, so a level needs its type. */
function levelCode(
  value: string | undefined,
  certificateType: string | undefined,
  serving: Serving,
) {
  const level = text(value, 'certificateLevel', { serving });
  if (!level) return;
  if (!certificateType)
    fail(
      'invalid_filter',
      'certificateLevel requires certificateType.',
      'Add the certificateType the level belongs to, such as P for level A, from faa_airmen_list_reference topic certificate_levels, or omit certificateLevel.',
      serving,
    );
  if (!singleLetter.test(level)) invalid('certificateLevel', serving);
  return level;
}
/** Normalize 1–11 rating or type-rating filters; a `level/` prefix splits at the first slash, and repeats collapse. */
function codeFilters(
  values: string[] | undefined,
  field: 'ratingCodes' | 'typeRatings',
  serving: Serving,
): CodeFilter[] {
  if (values === undefined) return [];
  if (!Array.isArray(values) || values.length < 1 || values.length > 11) invalid(field, serving);
  const filters = new Map<string, CodeFilter>();
  for (const value of values) {
    const checked = text(value, field, { max: Number.POSITIVE_INFINITY, serving });
    if (!checked) invalid(field, serving);
    // Keep exact spacing in type designators until the snapshot's separator-folded lookup.
    const normalized =
      field === 'typeRatings' ? value.trim().replace(/\s/gu, ' ').toUpperCase() : checked;
    const slash = normalized.indexOf('/');
    const level = slash < 0 ? undefined : normalized.slice(0, slash).trim();
    const code = slash < 0 ? normalized : normalized.slice(slash + 1).trim();
    if (!codePart.test(code) || (level !== undefined && !singleLetter.test(level)))
      invalid(field, serving);
    const filter = { code, ...(level !== undefined && { level }) };
    filters.set(codeLabel(filter), filter);
  }
  return [...filters.values()];
}
/** Shared syntax validation happens before any snapshot acquisition. */
function normalizedCredentials(input: CredentialInput, serving: Serving) {
  const certificateType = typeCode(input.certificateType, serving);
  const level = levelCode(input.certificateLevel, certificateType, serving);
  return {
    types: certificateType ? [certificateType] : [],
    ...(level && { level }),
    ratings: codeFilters(input.ratingCodes, 'ratingCodes', serving),
    typeRatings: codeFilters(input.typeRatings, 'typeRatings', serving),
  };
}
/** Expose only the canonical form used in the predicate. */
function credentialEcho({
  types: [certificateType],
  level,
  ratings,
  typeRatings,
}: ReturnType<typeof resolveCredentials>) {
  return {
    ...(certificateType && { certificateType }),
    ...(level && { certificateLevel: level }),
    ...(ratings?.length && { ratingCodes: ratings.map(codeLabel) }),
    ...(typeRatings?.length && { typeRatings: typeRatings.map(codeLabel) }),
  };
}
/** Whether one returned rating slot satisfies a filter. */
function matchesFilter(rating: Rating, filter: CodeFilter): boolean {
  return (
    rating.code === filter.code && (filter.level === undefined || rating.levelCode === filter.level)
  );
}
/**
 * A legacy key can fold to the requested first character only if it starts with that character
 * or with removable punctuation. Use the old BINARY index to exclude the other keys.
 */
function legacyNameCandidates(column: string, first: number): Where {
  const bindings: string[] = [];
  const ranges = [
    first,
    ...Array.from(NAME_PUNCTUATION, (character) => character.charCodeAt(0)),
  ].map((point) => {
    bindings.push(String.fromCodePoint(point));
    if (point === 0x10ffff) return `${column}>=?`;
    bindings.push(String.fromCodePoint(point === 0xd7ff ? 0xe000 : point + 1));
    return `(${column}>=? AND ${column}<?)`;
  });
  return { sql: `(${ranges.join(' OR ')})`, bindings };
}
/**
 * Equalities and BINARY index ranges over normalized names, so `%`, `_`, and `\` stay literal. A
 * whole-word range `TERM ` to `TERM!` holds exactly the values continuing with a space (U+0020 is
 * followed by U+0021). A prefix range ends before the term followed by U+10FFFF, the highest code
 * point; only a continuation that itself starts with that noncharacter falls outside it.
 */
function identityWhere(value: Selector | NormalizedName, schemaVersion: number): Where {
  if ('uniqueId' in value) return { sql: 'a.unique_id=?', bindings: [value.uniqueId] };
  const clauses = ["v.origin='basic'"],
    bindings: string[] = [];
  for (const [key, stored] of [
    ['lastName', 'v.last_name_normalized'],
    ['firstName', 'v.first_name_normalized'],
  ] as const) {
    const name = value[key];
    if (!name) continue;
    const term = foldName(name);
    let column: string = stored;
    if (schemaVersion !== SCHEMA_VERSION) {
      // Lone surrogate input is encoded as U+FFFD by SQLite bindings. Leave those rare terms to
      // the folded predicate directly rather than inferring a BINARY range from their JS value.
      const first = term.codePointAt(0);
      if (first !== undefined && term.isWellFormed()) {
        const candidates = legacyNameCandidates(stored, first);
        clauses.push(candidates.sql);
        bindings.push(...candidates.bindings);
      }
      column = `faa_fold_name(${stored})`;
    }
    if (value.nameMatch === 'exact') {
      clauses.push(`${column}=?`);
      bindings.push(term);
    } else if (value.nameMatch === 'prefix') {
      clauses.push(`${column}>=? AND ${column}<?`);
      bindings.push(term, `${term}\u{10FFFF}`);
    } else {
      clauses.push(`(${column}=? OR (${column}>=? AND ${column}<?))`);
      bindings.push(term, `${term} `, `${term}!`);
    }
  }
  if (value.state) {
    clauses.push('v.state=?');
    bindings.push(value.state);
  }
  if (value.city) {
    clauses.push('UPPER(v.city)=?');
    bindings.push(value.city);
  }
  if (value.zipCode) {
    if (value.zipCode.length === 5) {
      const extension = '[0-9][0-9][0-9][0-9]';
      // SQLite GLOB stops at NUL. Such a ZIP is preserved as source text but is not a valid shape.
      clauses.push(
        '(v.zip_code=? OR ((v.zip_code GLOB ? OR v.zip_code GLOB ?) AND instr(v.zip_code,char(0))=0))',
      );
      bindings.push(value.zipCode, `${value.zipCode}-${extension}`, `${value.zipCode}${extension}`);
    } else {
      clauses.push('v.zip_code IN (?,?)');
      bindings.push(value.zipCode, value.zipCode.replace('-', ''));
    }
  }
  return {
    sql: `a.unique_id IN (SELECT v.unique_id FROM identity_variants v WHERE ${clauses.join(' AND ')})`,
    bindings,
  };
}
function identity(row: Row, location: boolean): Identity {
  return {
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    ...(row.state && { state: row.state }),
    ...(row.country && { country: row.country }),
    ...(row.region && { region: row.region }),
    ...(location && row.city && { city: row.city }),
    ...(location && row.zip_code && { zipCode: row.zip_code }),
  };
}
function families(value: string | null | undefined): SourceFamily[] {
  return JSON.parse(value ?? '[]');
}
function airman(db: SnapshotDatabase, row: Row, location: boolean): Airman {
  const primary = identity(row, location);
  const variants = db
    .prepare<Row>(
      "SELECT * FROM identity_variants WHERE unique_id=? ORDER BY CASE family WHEN 'pilot' THEN 0 ELSE 1 END,origin,tuple",
    )
    .all(row.unique_id ?? '');
  const different = variants
    .filter((variant) => {
      const projected = identity(variant, location);
      return variant.origin === 'certificate'
        ? projected.firstName !== primary.firstName || projected.lastName !== primary.lastName
        : JSON.stringify(projected) !== JSON.stringify(primary);
    })
    .map((variant) => ({
      ...identity(variant, location),
      sourceFamily: variant.family as SourceFamily,
      origin: variant.origin as 'basic' | 'certificate',
    }));
  return {
    uniqueId: row.unique_id ?? '',
    ...primary,
    sourceFamilies: families(row.source_families),
    ...(different.length && { identityVariants: different }),
  };
}
function certificates(db: SnapshotDatabase, ids: string[]): Map<string, Certificate[]> {
  const result = new Map<string, Certificate[]>();
  if (!ids.length) return result;
  const rows = db
    .prepare<Row & { ordinal: number | null }>(
      `SELECT c.*,r.kind,r.ordinal,r.raw,r.level_code,r.code FROM certificates c LEFT JOIN ratings r ON c.record_id=r.record_id WHERE c.unique_id IN (${ids.map(() => '?').join(',')}) ORDER BY c.unique_id,c.type,c.level,c.record_id,r.kind,r.ordinal`,
    )
    .all(...ids);
  const records = new Map<string, Certificate>();
  for (const row of rows) {
    const recordId = row.record_id ?? '';
    let record = records.get(recordId);
    if (!record) {
      record = {
        recordId,
        sourceFamilies: families(row.source_families),
        type: describeCode(row.type ?? '', 'type'),
        ...(row.level && { level: describeCode(row.level, 'level', row.type ?? '') }),
        ...(row.legacy_expire_date_raw && { legacyExpireDateRaw: row.legacy_expire_date_raw }),
        ratings: [],
        typeRatings: [],
      };
      records.set(recordId, record);
      const person = result.get(row.unique_id ?? '') ?? [];
      person.push(record);
      result.set(row.unique_id ?? '', person);
    }
    if (row.raw !== null && row.ordinal !== null) {
      const rating: Rating = {
        raw: row.raw ?? '',
        ordinal: row.ordinal,
        ...(row.kind === 'rating'
          ? { ...describeCode(row.code ?? '', 'rating'), ...obsoleteRating(row.code ?? '') }
          : { code: row.code ?? '' }),
        ...(row.level_code && { levelCode: row.level_code }),
      };
      (row.kind === 'type_rating' ? record.typeRatings : record.ratings).push(rating);
    }
  }
  return result;
}
/**
 * Whether any returned certificate or medical record carries an undocumented code, a malformed source
 * date, or a malformed rating slot. Reads only the values a response returns, so withheld fields and
 * type-rating designators (never described) cannot trigger it.
 */
export function hasSourceQualityIssue(
  certificates: readonly Certificate[],
  medicalRecords: readonly MedicalRecord[] = [],
): boolean {
  const undocumented = (code: Code | undefined) => code !== undefined && !code.description;
  const malformed = (value: string | undefined, shape: RegExp) =>
    value !== undefined && !shape.test(value);
  return (
    certificates.some(
      (record) =>
        undocumented(record.type) ||
        undocumented(record.level) ||
        malformed(record.legacyExpireDateRaw, MONTH_DAY_YEAR) ||
        record.ratings.some(
          (rating) => undocumented(rating) || isMalformedSlot(rating.raw, rating.code),
        ) ||
        record.typeRatings.some((rating) => isMalformedSlot(rating.raw, rating.code)),
    ) ||
    medicalRecords.some(
      (record) =>
        undocumented(record.medicalClass) ||
        malformed(record.medicalDateRaw, MONTH_YEAR) ||
        malformed(record.medicalExpireDateRaw, MONTH_YEAR) ||
        malformed(record.basicMedCourseDateRaw, YEAR_MONTH_DAY) ||
        malformed(record.basicMedCmecDateRaw, YEAR_MONTH_DAY),
    )
  );
}
/** Person-query tools whose zero results route by the filters sent. */
type PersonTool =
  | 'faa_airmen_verify_certificate'
  | 'faa_airmen_verify_remote_pilot'
  | 'faa_airmen_search_instructors';
/** Filters that select people by their certificates, in the order a zero result names them. */
const CREDENTIAL_FILTERS = [
  'certificateType',
  'certificateLevel',
  'ratingCodes',
  'typeRatings',
] as const;
type CredentialFilter = (typeof CREDENTIAL_FILTERS)[number];
/**
 * How a zero result names each credential filter, the reference topic holding its vocabulary, and
 * whether it sends codes that must share one certificate.
 */
const credentialFilters: Record<
  CredentialFilter,
  { label: string; topic?: ReferenceTopic; codes?: true }
> = {
  certificateType: { label: 'certificate type' },
  certificateLevel: { label: 'certificate level', topic: 'certificate_levels' },
  ratingCodes: { label: 'rating codes', topic: 'ratings', codes: true },
  typeRatings: { label: 'type ratings', topic: 'type_ratings', codes: true },
};
/** Sent filters a retry must keep for the call to stay valid, per tool. */
const retryKeeps: Record<PersonTool, readonly string[]> = {
  faa_airmen_verify_certificate: ['lastName'],
  faa_airmen_verify_remote_pilot: ['lastName'],
  faa_airmen_search_instructors: [],
};
/** Under redaction a retry keeps both names, and city or ZIP can never be offered back. */
const redactedKeeps = ['lastName', 'firstName', 'city', 'zipCode'] as const;
/** The filters a zero-result person query actually sent, after normalization. */
export interface SentFilters {
  /** faa_airmen_verify_certificate only: the certificate type code sent. */
  certificateType?: string;
  /** Rating codes and type ratings sent, after normalization collapses repeats. */
  codeCount: number;
  /** Credential filters sent. */
  credentials: readonly CredentialFilter[];
  /** ID mode only: whether the Unique ID exists in this snapshot. */
  idExists?: boolean;
  /** Name and location filters sent. */
  identity: readonly string[];
  /** Instructor searches only: the certificate types searched. */
  instructorType?: InstructorType;
  /** Fields whose search key contains no letters or digits. */
  punctuationOnly: readonly ('lastName' | 'firstName' | 'city')[];
  /** Rating codes sent, without their levels. */
  ratingCodes: readonly string[];
  /** Sent filters a retry must keep; a stricter serving mode adds to this set. */
  required: readonly string[];
  tool: PersonTool;
  /**
   * A name or location search with credential filters: the people it matches without them, among
   * the searched instructor types on faa_airmen_search_instructors.
   */
  withoutCredentials?: number;
}
type InstructorType = NonNullable<InstructorInput['instructorType']>;
/** How a counted instructor zero result names the types searched. */
const instructorNouns: Record<InstructorType, string> = {
  flight: 'flight instructor',
  ground: 'ground instructor',
  both: 'flight or ground instructor',
};
/** The count sentence: how many the search matches without its credential filters. */
function countedSentence(sent: SentFilters, counted: number, inputs: string, wanted: string) {
  if (!sent.instructorType)
    return counted
      ? `${counted} ${counted === 1 ? 'person matches' : 'people match'} this name search without ${inputs}, and none holds a ${wanted} in this snapshot.`
      : `No person matches this name search even without ${inputs}.`;
  const noun = instructorNouns[sent.instructorType];
  return counted
    ? `${counted} ${noun}${counted === 1 ? ' matches' : 's match'} this search without ratingCodes, and none holds a ${noun} certificate carrying ${sent.codeCount > 1 ? 'every requested code' : 'the requested code'} in this snapshot.`
    : `No ${noun} matches this search even without ratingCodes.`;
}
function joined(items: readonly string[], word: 'and' | 'or'): string {
  return items.length > 1
    ? `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`
    : items.join('');
}
/**
 * What each CFII or MEI alternative's retry must add to reach F certificates. A bare CFII code on
 * faa_airmen_verify_certificate also matches a pilot (P) certificate's instrument rating unless the
 * call sent type F, and a ground-only instructor search can never match an alternative.
 */
function alternativesRetry(sent: SentFilters): string | undefined {
  if (sent.tool === 'faa_airmen_verify_certificate')
    return flightRetry(sent.certificateType, sent.credentials.includes('certificateLevel'));
  return sent.instructorType === 'ground' ? 'instructorType flight or both' : undefined;
}
/** Changing to F must also clear the original certificate level. */
function flightRetry(type: string | undefined, hasLevel: boolean): string | undefined {
  if (type === 'F') return hasLevel ? 'no certificateLevel' : undefined;
  return hasLevel ? 'certificateType F and no certificateLevel' : 'certificateType F';
}
/** Name and location filters a retry may drop: never a required one, never the only filter left. */
function droppable(sent: SentFilters): string[] {
  return sent.identity.filter(
    (filter) =>
      !sent.required.includes(filter) && sent.identity.length + sent.credentials.length > 1,
  );
}
/** Zero-result notice routed only by what the call sent; the absence sentence always leads. */
export function zeroResultNotice(sent: SentFilters): string {
  const labels = joined(
    sent.credentials.map((filter) => credentialFilters[filter].label),
    'and',
  );
  const inputs = joined(sent.credentials, 'or');
  const wanted =
    sent.credentials.length > 1
      ? 'single certificate carrying every requested credential'
      : `certificate matching the requested ${labels}`;
  const lookup = (filter: CredentialFilter) =>
    `the ${credentialFilters[filter].label} with faa_airmen_list_reference topic ${credentialFilters[filter].topic}`;
  const routed = sent.credentials.filter((filter) => credentialFilters[filter].topic);
  const coded = routed.filter((filter) => credentialFilters[filter].codes);
  // Sent rating codes always produce the coded sentence, so the alternatives follow the ratings route.
  const alternatives = instructorAlternatives(sent.ratingCodes, alternativesRetry(sent));
  // Rating and type-rating lookups share one sentence, so the same-certificate rule is stated once.
  const routes = [
    ...routed
      .filter((filter) => !credentialFilters[filter].codes)
      .map((filter) => `Check ${lookup(filter)}.`),
    ...(coded.length
      ? [
          `Check ${joined(coded.map(lookup), 'and')}${sent.codeCount > 1 ? '; all must occur on the same certificate' : ''}.`,
        ]
      : []),
    ...(alternatives ? [alternatives] : []),
  ];
  const parts = [
    'No record matched this releasable snapshot. This does not establish that a person is uncertificated.',
  ];
  if (sent.idExists === false)
    parts.push(
      'No person has this Unique ID in this snapshot; check its format with faa_airmen_list_reference topic identifiers, or rediscover it with faa_airmen_verify_certificate mode name.',
    );
  else if (sent.idExists)
    parts.push(
      sent.tool === 'faa_airmen_verify_remote_pilot'
        ? "This Unique ID holds no remote pilot (U) certificate; use faa_airmen_verify_certificate in ID mode to read the person's other certificates."
        : `This Unique ID holds no ${wanted}; retry faa_airmen_verify_certificate in ID mode without ${inputs} to read the person's other certificates.`,
      ...routes,
    );
  else {
    if (sent.punctuationOnly.length)
      parts.push(
        `The selected search treats remaining punctuation literally, so enter ${joined(sent.punctuationOnly, 'and')} as written in the FAA record (no letters or digits remain after normalization).`,
      );
    const counted = sent.withoutCredentials;
    if (sent.tool === 'faa_airmen_verify_remote_pilot')
      parts.push(
        'No candidate matching the name holds a remote pilot (U) certificate; use faa_airmen_verify_certificate in name mode to check the name and other certificates.',
      );
    else if (counted !== undefined) parts.push(countedSentence(sent, counted, inputs, wanted));
    // A counted name match leaves only the credentials to check; a counted miss only the filters.
    if (counted !== 0) parts.push(...routes);
    const nameSent = sent.identity.some(
      (filter) => filter === 'lastName' || filter === 'firstName',
    );
    const drop = droppable(sent);
    // A mode that keeps both names can drop only location filters, so the retry names them.
    const namesKept = ['lastName', 'firstName'].every((name) => sent.required.includes(name));
    const retry = !drop.length
      ? ''
      : namesKept
        ? `, then retry without ${joined(drop, 'or')}`
        : ', then retry with fewer name or location filters';
    if (counted === 0 || (counted === undefined && (nameSent || !routes.length)))
      parts.push(`Check faa_airmen_list_reference with topic identifiers${retry}.`);
  }
  return parts.join(' ');
}
function notice(provenance: Provenance | null, serving: Serving, extra = '', quality = false) {
  return [
    extra,
    limits,
    provenance?.stale
      ? 'This snapshot exceeds the configured source-age threshold; ask the operator to refresh it.'
      : '',
    serving.redacted ? redactionNotice : !serving.location ? locationDisabled : '',
    quality
      ? 'A returned record contains an undocumented code or a malformed source date or rating; raw values are retained.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}
/** Project a generation's full provenance to the fields every per-call result carries. */
export function callProvenance(provenance: Provenance): CallProvenance {
  const {
    sourceName,
    snapshotMonth,
    ageDays,
    ageBasis,
    stale,
    staleAfterDays,
    generationId,
    includeLocation,
  } = provenance;
  return {
    sourceName,
    snapshotMonth,
    ageDays,
    ageBasis,
    stale,
    staleAfterDays,
    generationId,
    includeLocation,
  };
}
function single(
  provenance: Provenance | null,
  appliedFilters: AppliedFilters,
  serving: Serving,
  extra = '',
  quality = false,
): SingleEnrichment {
  return {
    provenance: provenance && callProvenance(provenance),
    appliedFilters,
    notice: notice(provenance, serving, extra, quality),
    piiRedacted: serving.redacted,
  };
}
/** Describe the complete entries returned and the next reachable offset. */
function pageEnrichment(
  returnedCount: number,
  total: number,
  page: ReturnType<typeof paging>,
  enrichment: SingleEnrichment,
  empty: string,
  tool: PersonTool | 'faa_airmen_list_reference',
  ctx?: Context,
): ListEnrichment {
  ctx?.signal.throwIfAborted();
  const {
    values: { offset, limit },
    requestedLimit,
    strict,
  } = page;
  const record = (rule: 'limit_clamped' | 'deep_offset') => {
    const labels = { tool, rule };
    ctx?.log.info('FAA paging bound relaxed', labels);
    pagingRelaxations.add(1, labels);
  };
  const clamped = requestedLimit > limit;
  if (clamped) record('limit_clamped');
  if (offset > strictMaxOffset) record('deep_offset');
  const next = offset + returnedCount;
  const remaining = returnedCount > 0 && next < total;
  const atPagingCap = strict && remaining && next > strictMaxOffset;
  const hasMore = remaining && !atPagingCap;
  const extra =
    total === 0
      ? empty
      : offset >= total
        ? 'This page is past the available results; repeat the same tool with offset 0.'
        : '';
  return {
    ...enrichment,
    totalCount: total,
    returnedCount,
    hasMore,
    nextOffset: hasMore ? next : null,
    atPagingCap,
    notice: [
      enrichment.notice,
      extra,
      clamped ? `Requested limit ${requestedLimit} was reduced to ${limit}.` : '',
      atPagingCap ? 'Narrow the filters to reach remaining results within the offset cap.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** One paged person query and how each matched person becomes a result. */
interface PeopleQuery<T> {
  /** faa_airmen_verify_certificate only: the certificate type code sent. */
  certificateType?: string;
  /** Rating codes and type ratings sent, after repeats collapse. */
  codeCount: number;
  credentials: CredentialFilter[];
  filters: AppliedFilters;
  /**
   * Instructor searches only: the types searched and their certificate predicate, which a zero
   * result's count keeps when it drops the rating codes.
   */
  instructor?: { type: InstructorType; certificate: Where };
  page: ReturnType<typeof paging>;
  project(airman: Airman, certificates: Certificate[]): T;
  qualify?: Where;
  /** Rating codes sent, without their levels. */
  ratingCodes: string[];
  /** The certificates a result returns: the only records its source-quality check reads. */
  returned(match: T): Certificate[];
  tool: PersonTool;
}

/** Domain service; no query triggers acquisition, mutation, or network access. */
export class AirmenRegistryService {
  readonly mirror: AirmenMirror;
  /** The mirror imports by config.includeLocation alone; redaction narrows only what is served. */
  private readonly serving: Serving;
  constructor(
    readonly config: ServerConfig,
    dependencies: MirrorDependencies = {},
  ) {
    this.mirror = new AirmenMirror(config, dependencies);
    this.serving = {
      location: config.includeLocation && !config.redactPii,
      redacted: config.redactPii,
    };
  }
  initialize(signal?: AbortSignal) {
    return this.mirror.initialize(signal);
  }
  private async read<T extends QueryResult<unknown>>(
    location: boolean,
    run: (lease: SnapshotLease) => T,
    ctx?: Context,
  ): Promise<T> {
    ctx?.signal.throwIfAborted();
    try {
      using lease = await this.mirror.acquire();
      if (location && !lease.metadata.includeLocation)
        throw serviceUnavailable('The snapshot must be rebuilt before location filtering.', {
          reason: 'mirror_rebuild_required',
          retryable: false,
        });
      const result = run(lease);
      const refresh = await this.mirror.refreshState();
      if (refresh?.status === 'failed') {
        const interrupted = 'was interrupted before it recorded a result';
        /**
         * A run records its start before importing, and no other writer can publish while it holds
         * WRITER.lock, so a generation imported after that start is the one this run published.
         */
        if (Date.parse(lease.metadata.importedAt) > Date.parse(refresh.startedAt))
          result.enrichment.notice += ` The latest refresh published this snapshot, then ${refresh.stage === 'interrupted' ? interrupted : 'failed a later storage step'}.`;
        else {
          const outcome =
            refresh.stage === 'cancelled'
              ? 'was cancelled before it finished'
              : refresh.stage === 'interrupted'
                ? interrupted
                : 'failed';
          result.enrichment.notice += ` The latest refresh ${outcome}; this result uses the last complete published generation.`;
        }
      }
      ctx?.signal.throwIfAborted();
      return result;
    } catch (error) {
      if (ctx?.signal.aborted || error instanceof McpError) throw error;
      if (error instanceof MirrorError && error.stage === 'missing')
        throw serviceUnavailable('Local FAA mirror is not initialized.', {
          reason: 'mirror_missing',
          retryable: false,
        });
      throw databaseError(
        'Local FAA mirror could not be read; ask the operator to verify or rebuild it.',
        { reason: 'mirror_unavailable', retryable: true },
      );
    }
  }
  private people<T>(
    selectorValue: Selector | NormalizedName,
    getQuery: (db: SnapshotDatabase) => PeopleQuery<T>,
    ctx?: Context,
  ): Promise<QueryResult<{ matches: T[] }, ListEnrichment>> {
    return this.read(
      Boolean(
        ('city' in selectorValue && selectorValue.city) ||
          ('zipCode' in selectorValue && selectorValue.zipCode),
      ),
      (lease) => {
        const query = getQuery(lease.db);
        const { page } = query;
        const identity = identityWhere(selectorValue, lease.metadata.schemaVersion);
        /** Narrow the identity predicate to people holding one qualifying certificate. */
        const holding = (qualify?: Where): Where =>
          qualify
            ? {
                sql: `${identity.sql} AND EXISTS(SELECT 1 FROM certificates c WHERE c.unique_id=a.unique_id AND ${qualify.sql})`,
                bindings: [...identity.bindings, ...qualify.bindings],
              }
            : identity;
        const where = holding(query.qualify);
        const count = ({ sql, bindings }: Where) =>
          lease.db
            .prepare<{ n: number }>(`SELECT COUNT(*) n FROM airmen a WHERE ${sql}`)
            .get(...bindings)?.n ?? 0;
        const total = count(where);
        const rows = lease.db
          .prepare<Row>(
            `SELECT a.* FROM airmen a WHERE ${where.sql} ORDER BY a.last_name_normalized,a.first_name_normalized,a.unique_id LIMIT ? OFFSET ?`,
          )
          .all(...where.bindings, page.values.limit, page.values.offset);
        const certs = certificates(
          lease.db,
          rows.map((row) => row.unique_id ?? ''),
        );
        const matches = rows.map((row) =>
          query.project(
            airman(lease.db, row, this.serving.location),
            certs.get(row.unique_id ?? '') ?? [],
          ),
        );
        const common = {
          tool: query.tool,
          credentials: query.credentials,
          codeCount: query.codeCount,
          ratingCodes: query.ratingCodes,
          ...(query.certificateType && { certificateType: query.certificateType }),
          ...(query.instructor && { instructorType: query.instructor.type }),
        };
        const sent = (): SentFilters => {
          if ('uniqueId' in selectorValue)
            return {
              ...common,
              identity: [],
              punctuationOnly: [],
              required: [],
              // bun:sqlite reports a missing row as null, better-sqlite3 as undefined.
              idExists: Boolean(
                lease.db
                  .prepare('SELECT 1 FROM airmen WHERE unique_id=?')
                  .get(selectorValue.uniqueId),
              ),
            };
          const sentIdentity = identityFilters.filter((filter) => selectorValue[filter]);
          return {
            ...common,
            identity: sentIdentity,
            punctuationOnly: (['lastName', 'firstName', 'city'] as const).filter((field) => {
              const term = selectorValue[field];
              return term && !/[\p{L}\p{N}]/u.test(field === 'city' ? term : foldName(term));
            }),
            required: [...retryKeeps[query.tool], ...(this.serving.redacted ? redactedKeeps : [])],
            /**
             * One extra count without the credential filters separates a name or location miss from
             * a credential miss; an instructor search keeps its instructor certificate types. A
             * rating-only instructor search has nothing to count.
             */
            ...(query.credentials.length > 0 &&
              sentIdentity.length > 0 && {
                withoutCredentials: count(holding(query.instructor?.certificate)),
              }),
          };
        };
        const enrichment = pageEnrichment(
          matches.length,
          total,
          page,
          single(
            lease.provenance,
            query.filters,
            this.serving,
            '',
            hasSourceQualityIssue(matches.flatMap(query.returned)),
          ),
          total === 0 ? zeroResultNotice(sent()) : '',
          query.tool,
          ctx,
        );
        return { data: { matches }, enrichment };
      },
      ctx,
    );
  }
  /** Credential filters select people holding all of them on one certificate, without hiding their other certificates. */
  verifyCertificates(
    input: VerifyInput,
    ctx?: Context,
  ): Promise<QueryResult<{ matches: CertificateMatch[] }, ListEnrichment>> {
    keys(input, [...identityKeys, ...pageKeys, ...CREDENTIAL_FILTERS]);
    const serving = searchServing(input, this.serving);
    const selected = selector(input, serving),
      page = paging(input, this.config, serving),
      filters = normalizedCredentials(input, serving);
    if (selected.mode === 'name') nameGate(selected, serving, personHint);
    return this.people(
      selected,
      (db) => {
        const resolved = resolveCredentials(
          db,
          filters,
          flightRetry(filters.types[0], filters.level !== undefined),
        );
        const echo = credentialEcho(resolved);
        const credentials = CREDENTIAL_FILTERS.filter((filter) => filter in echo);
        return {
          tool: 'faa_airmen_verify_certificate',
          page,
          ...(echo.certificateType && { certificateType: echo.certificateType }),
          filters: { ...selected, ...page.values, ...echo },
          credentials,
          codeCount: (echo.ratingCodes?.length ?? 0) + (echo.typeRatings?.length ?? 0),
          ratingCodes: filters.ratings.map(({ code }) => code),
          ...(credentials.length && { qualify: certificateWhere(resolved.types, resolved) }),
          project: (airman, certificates) => ({ airman, certificates }),
          returned: (match) => match.certificates,
        };
      },
      ctx,
    );
  }
  /** Count each primary BASIC identity once, without reading or returning person records. */
  countAirmen(input: CountInput, ctx?: Context): Promise<QueryResult<CountData>> {
    const { groupBy, includeMedicalBreakdown } = input;
    if (includeMedicalBreakdown && this.serving.redacted)
      redactionRefusal(
        'Medical reporting counts are unavailable',
        `For geography totals, omit includeMedicalBreakdown or set it to false; ${operatorOff} for medical counts.`,
      );
    keys(input, ['groupBy', 'state', 'includeMedicalBreakdown', ...CREDENTIAL_FILTERS]);
    if (groupBy !== 'state' && groupBy !== 'region') invalid('groupBy');
    const state = stateCode(input.state);
    const filters = normalizedCredentials(input, this.serving);
    return this.read(
      false,
      ({ db, provenance }) => {
        const resolved = resolveCredentials(
          db,
          filters,
          flightRetry(filters.types[0], filters.level !== undefined),
        );
        const credential = certificateWhere(resolved.types, resolved);
        const states = [...STATE_CODES];
        /** A foreign province can share a USPS abbreviation. The FAA records USPS addresses as USA. */
        const group =
          groupBy === 'region'
            ? "NULLIF(a.region,'')"
            : state
              ? 'a.state'
              : `CASE WHEN a.country='USA' AND a.state IN (${states.map(() => '?').join(',')}) THEN a.state END`;
        const clauses = [
          ...(state ? ["a.country='USA' AND a.state=?"] : []),
          ...(credential.sql
            ? [
                `EXISTS(SELECT 1 FROM certificates c WHERE c.unique_id=a.unique_id AND ${credential.sql})`,
              ]
            : []),
        ];
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const bindings = [
          ...(groupBy === 'state' && !state ? states : []),
          ...(state ? [state] : []),
          ...credential.bindings,
        ];
        type Bucket = { code: string | null; count: number };
        let medicalBreakdown: MedicalCohort[] | undefined;
        if (includeMedicalBreakdown) {
          // Choose one intact record before grouping. The left join retains airmen with no fields.
          const rows = db
            .prepare<
              Bucket & {
                med_class: string | null;
                medical: number;
                expiry: number;
                course: number;
                cmec: number;
              }
            >(`SELECT ${group} AS code, m.med_class,
              m.med_date IS NOT NULL AS medical, m.med_exp_date IS NOT NULL AS expiry,
              m.basicmed_course_date IS NOT NULL AS course, m.basicmed_cmec_date IS NOT NULL AS cmec,
              COUNT(*) AS count
            FROM airmen a LEFT JOIN medical_records m ON m.rowid=(
              SELECT r.rowid FROM medical_records r WHERE r.unique_id=a.unique_id
              ORDER BY instr(r.source_families, '"pilot"')>0 DESC, r.tuple LIMIT 1
            ) ${where}
            GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`)
            .all(...bindings);
          medicalBreakdown = rows.map(
            ({ code, count, med_class, medical, expiry, course, cmec }) => ({
              code,
              count,
              ...(med_class && { medicalClass: describeCode(med_class, 'medical') }),
              medicalDate: Boolean(medical),
              medicalExpireDate: Boolean(expiry),
              basicMedCourseDate: Boolean(course),
              basicMedCmecDate: Boolean(cmec),
            }),
          );
        }
        const buckets =
          medicalBreakdown ??
          db
            .prepare<Bucket>(
              `SELECT ${group} AS code, COUNT(*) AS count FROM airmen a ${where} GROUP BY 1 ORDER BY 1`,
            )
            .all(...bindings);
        const totals = new Map<string | null, number>();
        let totalCount = 0;
        for (const { code, count } of buckets) {
          totals.set(code, (totals.get(code) ?? 0) + count);
          totalCount += count;
        }
        const missing = totals.get(null) ?? 0;
        const groups = [...totals].flatMap(([code, count]) =>
          code === null ? [] : [{ code, count }],
        );
        return {
          data: {
            groups,
            ...(medicalBreakdown && { medicalBreakdown }),
            totalCount,
            ...(groupBy === 'state'
              ? { groupBy, noState: missing }
              : { groupBy, noRegion: missing }),
          },
          enrichment: single(
            provenance,
            { groupBy, ...(state && { state }), ...credentialEcho(resolved) },
            this.serving,
            [
              totalCount
                ? ''
                : 'No primary BASIC identity matched these filters in the releasable snapshot.',
              medicalBreakdown ? medicalDisclaimer : '',
            ]
              .filter(Boolean)
              .join(' '),
          ),
        };
      },
      ctx,
    );
  }
  /** Remote pilot matches retain all U certificate records, without a currency verdict. */
  verifyRemotePilot(
    input: IdentityInput & Paging,
    ctx?: Context,
  ): Promise<QueryResult<{ matches: RemotePilotMatch[] }, ListEnrichment>> {
    keys(input, [...identityKeys, ...pageKeys]);
    const serving = searchServing(input, this.serving);
    const selected = selector(input, serving),
      page = paging(input, this.config, serving);
    if (selected.mode === 'name') nameGate(selected, serving, personHint);
    return this.people(
      selected,
      () => ({
        tool: 'faa_airmen_verify_remote_pilot',
        page,
        filters: { ...selected, ...page.values, certificateType: 'U' },
        credentials: [],
        codeCount: 0,
        ratingCodes: [],
        qualify: certificateWhere(['U']),
        project: (airman, records) => ({
          airman,
          remotePilotCertificates: records.filter((record) => record.type.code === 'U'),
        }),
        returned: (match) => match.remotePilotCertificates,
      }),
      ctx,
    );
  }
  /** Every requested rating must occur on one qualifying instructor certificate. */
  searchInstructors(
    input: InstructorInput,
    ctx?: Context,
  ): Promise<QueryResult<{ matches: InstructorMatch[] }, ListEnrichment>> {
    keys(input, [...nameKeys, ...pageKeys, 'instructorType', 'ratingCodes']);
    const serving = searchServing(input, this.serving);
    locationGate(input, serving, locationRetry.instructors);
    const selected = names(input, serving),
      page = paging(input, this.config, serving),
      instructorType = input.instructorType ?? 'both';
    if (!['flight', 'ground', 'both'].includes(instructorType)) invalid('instructorType', serving);
    const ratings = codeFilters(input.ratingCodes, 'ratingCodes', serving);
    if (!identityFilters.some((filter) => selected[filter]) && !ratings.length)
      fail(
        'missing_search_filter',
        this.serving.redacted
          ? `Instructor search requires ${bothNames}.`
          : `Instructor search requires lastName, firstName, state, ${this.serving.location ? 'city, zipCode, ' : ''}or ratingCodes.`,
        this.serving.redacted
          ? `Call faa_airmen_search_instructors with ${bothNames}; ${operatorOff} to search by state or rating alone.`
          : undefined,
      );
    nameGate(selected, serving, instructorHint);
    const types =
      instructorType === 'flight' ? ['F'] : instructorType === 'ground' ? ['G'] : ['F', 'G'];
    return this.people(
      selected,
      (db) => {
        resolveCredentials(
          db,
          { types, ratings },
          instructorType === 'ground' ? 'instructorType flight or both' : undefined,
        );
        return {
          tool: 'faa_airmen_search_instructors',
          page,
          filters: {
            ...selected,
            ...page.values,
            instructorType,
            ratingCodes: ratings.map(codeLabel),
            ratingSemantics: 'all codes on the same qualifying certificate',
          },
          credentials: ratings.length ? ['ratingCodes'] : [],
          codeCount: ratings.length,
          ratingCodes: ratings.map(({ code }) => code),
          instructor: { type: instructorType, certificate: certificateWhere(types) },
          qualify: certificateWhere(types, { ratings }),
          project: (airman, records) => ({
            airman,
            instructorCertificates: records.filter(
              (record) =>
                types.includes(record.type.code) &&
                ratings.every((filter) =>
                  record.ratings.some((rating) => matchesFilter(rating, filter)),
                ),
            ),
          }),
          returned: (match) => match.instructorCertificates,
        };
      },
      ctx,
    );
  }
  /** Retrieve every pilot-family certificate with complete ordered rating slots. */
  getRatings(input: { uniqueId: string }, ctx?: Context): Promise<QueryResult<RatingsData>> {
    keys(input, ['uniqueId']);
    const uniqueId = id(input.uniqueId);
    return this.read(
      false,
      (lease) => {
        const row = lease.db.prepare<Row>('SELECT * FROM airmen WHERE unique_id=?').get(uniqueId);
        if (!row)
          return {
            data: { found: false },
            enrichment: single(lease.provenance, { uniqueId }, this.serving, noPerson),
          };
        const records = (certificates(lease.db, [uniqueId]).get(uniqueId) ?? []).filter((record) =>
          record.sourceFamilies.includes('pilot'),
        );
        return {
          data: {
            found: true,
            airman: airman(lease.db, row, this.serving.location),
            certificates: records,
          },
          enrichment: single(
            lease.provenance,
            { uniqueId },
            this.serving,
            records.length
              ? ''
              : 'No pilot-family certificate was reported; faa_airmen_verify_certificate mode id returns every certificate, non-pilot ones included.',
            hasSourceQualityIssue(records),
          ),
        };
      },
      ctx,
    );
  }
  /**
   * Return medical information without calculating expiry, fitness, or eligibility. Redaction
   * rejects every call first, so no input or ID is checked against the snapshot.
   */
  getMedical(input: { uniqueId: string }, ctx?: Context): Promise<QueryResult<MedicalData>> {
    if (this.serving.redacted)
      redactionRefusal(
        'Medical fields are withheld',
        `Use faa_airmen_verify_certificate or faa_airmen_get_type_ratings for certificate records; ${operatorOff} to read informational medical fields.`,
      );
    keys(input, ['uniqueId']);
    const uniqueId = id(input.uniqueId);
    return this.read(
      false,
      (lease) => {
        const row = lease.db.prepare<Row>('SELECT * FROM airmen WHERE unique_id=?').get(uniqueId);
        if (!row)
          return {
            data: { found: false, disclaimer: medicalDisclaimer },
            enrichment: single(lease.provenance, { uniqueId }, this.serving, noPerson),
          };
        const medicalRecords: MedicalRecord[] = lease.db
          .prepare<Row>('SELECT * FROM medical_records WHERE unique_id=? ORDER BY tuple')
          .all(uniqueId)
          .map((record) => ({
            sourceFamilies: families(record.source_families),
            ...(record.med_class && { medicalClass: describeCode(record.med_class, 'medical') }),
            ...(record.med_date && { medicalDateRaw: record.med_date }),
            ...(record.med_exp_date && { medicalExpireDateRaw: record.med_exp_date }),
            ...(record.basicmed_course_date && {
              basicMedCourseDateRaw: record.basicmed_course_date,
            }),
            ...(record.basicmed_cmec_date && { basicMedCmecDateRaw: record.basicmed_cmec_date }),
          }));
        return {
          data: {
            found: true,
            airman: airman(lease.db, row, this.serving.location),
            medicalRecords,
            hasReportedMedicalFields: medicalRecords.length > 0,
            disclaimer: medicalDisclaimer,
          },
          enrichment: single(
            lease.provenance,
            { uniqueId },
            this.serving,
            medicalRecords.length
              ? ''
              : 'The person is present but no medical or BasicMed fields were reported; this is not an adverse finding.',
            hasSourceQualityIssue([], medicalRecords),
          ),
        };
      },
      ctx,
    );
  }
  /** Static references and status work before mirror initialization. */
  async listReference(
    input: ReferenceInput,
    ctx?: Context,
  ): Promise<QueryResult<ReferenceData, ListEnrichment>> {
    keys(input, ['topic', 'filter', ...pageKeys]);
    const page = paging(input, this.config),
      filter = text(input.filter, 'filter', { max: 80 }),
      topic = input.topic;
    if (!REFERENCE_TOPICS.includes(topic)) invalid('topic');
    if (filter && ['identifiers', 'medical_guidance', 'mirror_status'].includes(topic))
      fail(
        'invalid_filter',
        'filter applies only to topics certificate_types, certificate_levels, ratings, and type_ratings.',
        'Retry without filter for this topic.',
      );
    const appliedFilters = { topic, ...page.values, ...(filter && { filter }) };
    const finish = (
      entries: ReferenceData['entries'],
      provenance: Provenance | null,
      mirrorStatus?: ReferenceData['mirrorStatus'],
    ): QueryResult<ReferenceData, ListEnrichment> => {
      const filtered = entries
        .filter(
          (entry) =>
            !filter || `${entry.code} ${entry.description ?? ''}`.toUpperCase().includes(filter),
        )
        .sort(
          (a, b) =>
            a.code.localeCompare(b.code) ||
            (a.certificateType ?? '').localeCompare(b.certificateType ?? ''),
        );
      const enrichment = provenance
        ? single(provenance, appliedFilters, this.serving)
        : { provenance: null, appliedFilters, notice: '', piiRedacted: this.serving.redacted };
      const { offset, limit } = page.values;
      const entriesOnPage = filtered.slice(offset, offset + limit);
      const pagingEnrichment = pageEnrichment(
        entriesOnPage.length,
        filtered.length,
        page,
        enrichment,
        'No reference entry matched; retry faa_airmen_list_reference without filter.',
        'faa_airmen_list_reference',
        ctx,
      );
      return {
        data: { topic, entries: entriesOnPage, ...(mirrorStatus && { mirrorStatus }) },
        enrichment: pagingEnrichment,
      };
    };
    if (topic === 'type_ratings')
      return this.read(
        false,
        (lease) =>
          finish(
            lease.db
              .prepare<{ code: string }>(
                "SELECT DISTINCT code FROM ratings WHERE kind='type_rating' ORDER BY code",
              )
              .all()
              .map((row) => ({ code: row.code, sourceUrls: [FAA_SOURCE_URL] })),
            lease.provenance,
          ),
        ctx,
      );
    if (topic === 'mirror_status') {
      const status = await this.mirror.status();
      const policy = !status.importPolicy
        ? 'not yet imported'
        : status.importPolicy.includeLocation
          ? 'enabled'
          : 'disabled';
      const refreshState = mirrorRefreshState(status.refresh);
      const mirrorStatus: NonNullable<ReferenceData['mirrorStatus']> = {
        state: status.status,
        refreshState,
        ...(status.provenance && { provenance: status.provenance }),
        ...(status.refresh?.status === 'failed' && {
          lastRefreshFailure: status.refresh.stage ?? 'unavailable',
        }),
      };
      const record =
        refreshState === 'unreadable'
          ? ' Refresh record: REFRESH.json in the mirror directory is unreadable; it records only the last refresh outcome, so the operator can remove it, and the next refresh rewrites it.'
          : '';
      return finish(
        [
          {
            code: 'mirror_status',
            guidance: `Mirror state: ${status.status}.${record} Initialize with faa-airmen-registry-mirror init; refresh with faa-airmen-registry-mirror refresh. Location import policy: ${policy}. Personal-data redaction: ${this.serving.redacted ? 'on, so city, ZIP, and medical fields are withheld and name searches require both lastName and firstName; the operator turns it off with FAA_AIRMEN_REDACT_PII=false' : 'off'}.`,
            sourceUrls: [FAA_SOURCE_URL],
          },
        ],
        status.provenance,
        mirrorStatus,
      );
    }
    return finish(staticReference(topic, this.serving.redacted), null);
  }
}
/** The mirror_status refresh lifecycle state for the last recorded refresh. */
function mirrorRefreshState(
  refresh: RefreshState | null,
): NonNullable<ReferenceData['mirrorStatus']>['refreshState'] {
  if (!refresh) return 'idle';
  switch (refresh.status) {
    case 'complete':
      return 'idle';
    case 'in_progress':
      return 'running';
    case 'failed':
      return 'failed';
    case 'unreadable':
      return 'unreadable';
    default: {
      const unhandled: never = refresh;
      return unhandled;
    }
  }
}
let service: AirmenRegistryService | undefined;
/** Initialize one process-level domain service without opening or downloading a mirror. */
export function initAirmenRegistryService(
  config: ServerConfig,
  dependencies: MirrorDependencies = {},
): AirmenRegistryService {
  service = new AirmenRegistryService(config, dependencies);
  return service;
}
/** Access the service initialized by createApp setup. */
export function getAirmenRegistryService(): AirmenRegistryService {
  if (!service)
    throw new Error(
      'AirmenRegistryService is not initialized; call initAirmenRegistryService in setup.',
    );
  return service;
}
