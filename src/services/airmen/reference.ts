/**
 * @fileoverview FAA HelpComm January 2020 code tables, regulation-sourced additions, and sourced
 * interpretation guidance.
 * @module services/airmen/reference
 */
import type { Code, ReferenceEntry, ReferenceTopic } from './contracts.js';

/**
 * Canonical FAA publication page: it distributes HelpComm with the releasable archive and is the
 * only acquisition source, which operators cannot override.
 */
export const FAA_SOURCE_URL =
  'https://www.faa.gov/licenses_certificates/airmen_certification/releasable_airmen_download';
const inquiry = 'https://amsrvs.registry.faa.gov/airmeninquiry/';
/** EXPIRE DATE lacks the issue date needed to select the applicable rule. */
export const INSTRUCTOR_DATE =
  'Flight instructor (F) EXPIRE DATE (MMDDYYYY) marks the end of the 24-calendar-month recent experience period under 14 CFR 61.197 for certificates issued on or after December 1, 2024, or expiration for earlier certificates. The file omits issue dates. A past date may have been superseded. Confirm current status in FAA Airmen Inquiry.';
const part61 =
  'https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-A/section-61.5';
const part107 = [
  'https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-107/subpart-B/section-107.12',
  'https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-107/subpart-A/section-107.3',
];
const revisionDate = '2026-12-28';
const revision = `FAA HelpComm, January 2020; packaged reference revision ${revisionDate}.`;
const packaged = `Packaged reference revision ${revisionDate}.`;
const types: Record<string, string> = {
  P: 'Pilot',
  F: 'Flight instructor',
  A: 'Authorized aircraft instructor',
  U: 'Remote pilot',
  G: 'Ground instructor',
  E: 'Flight engineer',
  H: 'Flight engineer (Special Purpose–Lessee)',
  X: 'Flight engineer (Foreign Based)',
  M: 'Mechanic',
  T: 'Control tower operator',
  R: 'Repairman',
  I: 'Repairman experimental aircraft builder',
  L: 'Repairman light sport aircraft',
  W: 'Parachute rigger',
  D: 'Dispatcher',
  N: 'Flight navigator',
  J: 'Flight navigator (Special Purpose–Lessee)',
};
const levels = {
  P: {
    A: 'Airline transport pilot',
    C: 'Commercial pilot',
    P: 'Private pilot',
    V: 'Recreational pilot',
    T: 'Sport pilot',
    S: 'Student pilot',
  },
  W: { U: 'Master parachute rigger', W: 'Senior parachute rigger' },
};
/** Slot levels are independent of the certificate enclosing the rating. */
export const slotLevels = {
  ratingCodes: new Set([...Object.values(levels).flatMap(Object.keys), ...Object.keys(types)]),
  typeRatings: new Set(Object.keys(levels.P)),
};
const ratings: Record<string, string> = {
  ADV: 'ADVANCED',
  AIR: 'LIGHTER-THAN-AIR AIRSHIP',
  AIRCR: 'AIRCRAFT',
  AIRFR: 'AIRFRAME',
  AIRPL: 'AIRPLANES',
  ALL: 'FEDERAL AVIATION ADMINISTRATION FLIGHT STANDARDS SERVICE INSPECTOR ALL RATINGS AUTHORIZED',
  AME: 'AIRPLANE MULTIENGINE',
  AMEL: 'AIRPLANE MULTIENGINE LAND',
  AMELC: 'AIRPLANE MULTIENGINE LAND LIMITED TO CENTER THRUST',
  AMES: 'AIRPLANE MULTIENGINE SEA',
  ASE: 'AIRPLANE SINGLE ENGINE',
  ASEL: 'AIRPLANE SINGLE ENGINE LAND',
  ASES: 'AIRPLANE SINGLE ENGINE SEA',
  ASME: 'AIRPLANE SINGLE AND MULTIENGINE',
  BACK: 'BACK',
  BAL: 'LIGHTER-THAN-AIR FREE BALLOON',
  BASIC: 'BASIC',
  CHEST: 'CHEST',
  ENGINE: 'AIRCRAFT ENGINE',
  FAR: 'FEDERAL AIR REGULATIONS',
  GL: 'GLIDER',
  GLAT: 'GLIDER AERO TOW',
  GLATGT: 'GLIDER AERO TOW AND GROUND TOW',
  GLATSL: 'GLIDER AERO TOW AND SELF LAUNCH',
  GLGT: 'GLIDER GROUND TOW',
  GLGTSL: 'GLIDER GROUND TOW AND SELF LAUNCH',
  GLSL: 'GLIDER SELF LAUNCH',
  'GROUP I': 'GROUP I',
  'GROUP II': 'GROUP II',
  GYRO: 'ROTORCRAFT-GYROPLANE',
  HEL: 'ROTORCRAFT-HELICOPTER',
  HELGY: 'ROTORCRAFT HELICOPTER AND GYROPLANE',
  INSPT: 'INSPECTION',
  INST: 'INSTRUMENT',
  INSTA: 'INSTRUMENT AIRPLANE',
  INSTH: 'INSTRUMENT HELICOPTER',
  INSTI: 'INSTRUMENT AIRPLANE AND HELICOPTER',
  INSTP: 'INSTRUMENT POWERED-LIFT',
  JET: 'TURBOJET POWERED',
  LAP: 'LAP',
  LTA: 'LIGHTER-THAN-AIR',
  LTO: 'LINK TRAINER OPERATOR',
  MAINT: 'MAINTENANCE',
  METEOR: 'METEOROLOGY',
  NAV: 'NAVIGATION',
  PLIFT: 'POWERED-LIFT',
  POWER: 'POWERPLANT',
  RADIO: 'RADIO NAVIGATION',
  RECIP: 'RECIPROCATING ENGINE POWERED',
  ROTOR: 'ROTORCRAFT',
  SEAT: 'SEAT',
  SPORT: 'SPORT',
  SPUR: 'SPECIAL PURPOSE',
  // Absent from HelpComm; the one rating 14 CFR Part 107 issues on every U certificate.
  SUAS: 'SMALL UNMANNED AIRCRAFT SYSTEM',
  TPROP: 'TURBOPROPELLER POWERED',
};
/**
 * USPS codes beyond the 50 states that FAA BASIC records carry: DC, the territories, the freely
 * associated states, and the military AA, AE, and AP. Airmen with foreign addresses carry no state.
 */
export const NON_STATE_CODES = [
  'DC',
  'PR',
  'GU',
  'VI',
  'MP',
  'AS',
  'FM',
  'MH',
  'PW',
  'AA',
  'AE',
  'AP',
] as const;
/** Every state code a BASIC record can carry: the 50 states plus `NON_STATE_CODES`. */
export const STATE_CODES: ReadonlySet<string> = new Set([
  ...'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(
    ' ',
  ),
  ...NON_STATE_CODES,
]);
/** Where a Unique ID comes from: every tool whose results carry one on each `airman`. */
export const UNIQUE_ID_SOURCE =
  'a faa_airmen_verify_certificate, faa_airmen_search_instructors, or faa_airmen_verify_remote_pilot result';
/** `A, B, or C`, the serial comma the instructor mapping is written with. */
function series(items: readonly string[], word: 'and' | 'or'): string {
  return items.length > 2
    ? `${items.slice(0, -1).join(', ')}, ${word} ${items.at(-1)}`
    : items.join(` ${word} `);
}
/** 14 CFR 61.5(c)–(d): the flight instructor (F) codes behind CFII and MEI, and the ground-only codes. */
const cfiiCodes = ['INSTA', 'INSTH', 'INSTI', 'INSTP'];
const meiCodes = ['AME', 'ASME'];
const groundOnlyCodes = ['INST', 'ADV', 'BASIC'];
const cfii = `CFII is ${series(cfiiCodes, 'or')} on a flight instructor (F) certificate`;
const mei = `MEI is ${series(meiCodes, 'or')} on F`;
/** The CFII, MEI, and ground-only mapping each `ratingCodes` description states once. */
export const INSTRUCTOR_RATING_MAP = `${cfii}; ${mei}; ${series(groundOnlyCodes, 'and')} occur only on ground instructor (G) certificates.`;
/** Sent codes, the shorthand included, after which a ratings route names the alternatives. */
const alternativeCodes = new Set(['CFII', 'MEI', ...cfiiCodes, ...meiCodes]);
/**
 * The sentence that follows a zero result's ratings route when the sent codes (without their
 * levels) name CFII, MEI, or one of their codes: one call per alternative, since codes in one call
 * AND, each sent `retryWith` the filter that confines it to F when the call's own filters don't.
 */
export function instructorAlternatives(
  codes: readonly string[],
  retryWith?: string,
): string | undefined {
  return codes.some((code) => alternativeCodes.has(code))
    ? `${cfii}, and ${mei}; send one call per alternative${retryWith ? `, with ${retryWith}` : ''}.`
    : undefined;
}
/** 14 CFR 61.5(c)–(d) instructor ratings and their FAA codes. */
const instructorGuidance = (note: string) => ({
  guidance: `${revision} ${note} (14 CFR 61.5(c)–(d)).`,
  sourceUrls: [FAA_SOURCE_URL, part61],
});
/** Sourced per-entry rating guidance; every other rating cites HelpComm alone. */
const ratingGuidance: Record<string, { guidance: string; sourceUrls: string[] }> = {
  ...Object.fromEntries(
    cfiiCodes.map((code) => [
      code,
      instructorGuidance(`On F this is the instrument instructor rating; ${cfii}`),
    ]),
  ),
  ...Object.fromEntries(
    meiCodes.map((code) => [
      code,
      instructorGuidance(`On F this rating includes multiengine airplane instruction; ${mei}`),
    ]),
  ),
  ASE: instructorGuidance(`On F this is the single-engine airplane rating, not MEI; ${mei}`),
  ...Object.fromEntries(
    groundOnlyCodes.map((code) => [
      code,
      instructorGuidance(`Occurs only on a ground instructor (G) certificate; ${cfii}`),
    ]),
  ),
  SUAS: {
    guidance: `Absent from FAA HelpComm; described from 14 CFR 107.12 and 107.3: Part 107 issues one rating, the small UAS rating, on the remote pilot (U) certificate. ${packaged}`,
    sourceUrls: part107,
  },
};
const obsolete = new Set(
  'AIRCR AIRPL ALL ENGINE FAR LTA LTO METEOR NAV RADIO ROTOR SPUR'.split(' '),
);
const medical: Record<string, string> = { '1': 'First', '2': 'Second', '3': 'Third' };
const codeTables = { type: types, rating: ratings, medical };

type CodeKind = keyof typeof codeTables | 'level';

function ownValue<T>(table: Record<string, T>, code: string): T | undefined {
  return Object.hasOwn(table, code) ? table[code] : undefined;
}
/** Levels are documented per certificate type; other kinds share one table. */
function tableFor(kind: CodeKind, certificateType = ''): Record<string, string> | undefined {
  return kind === 'level' ? ownValue(levels, certificateType) : codeTables[kind];
}

/** Description comparison key: case-insensitive, with underscore and space interchangeable. */
function descriptionKey(value: string): string {
  return value.replaceAll('_', ' ').replace(/\s+/gu, ' ').trim().toUpperCase();
}
const typesByDescription = new Map(
  Object.entries(types).map(([code, description]) => [descriptionKey(description), code]),
);
/** The certificate type letter whose documented description matches, if any. */
export function certificateTypeFor(value: string): string | undefined {
  return typesByDescription.get(descriptionKey(value));
}

/** Whether the packaged reference documents a type, level (per certificate type), rating, or medical class code. */
export function isDocumentedCode(code: string, kind: CodeKind, certificateType?: string): boolean {
  const table = tableFor(kind, certificateType);
  return Boolean(table && Object.hasOwn(table, code));
}

/** Describe only source-documented codes; unknown values remain unchanged. */
export function describeCode(code: string, kind: CodeKind, certificateType?: string): Code {
  const table = tableFor(kind, certificateType);
  const description = table && ownValue(table, code);
  return { code, ...(description ? { description } : {}) };
}
/** Add an obsolete marker only when the FAA table explicitly marks it. */
export function obsoleteRating(code: string): { obsolete?: boolean } {
  return obsolete.has(code) ? { obsolete: true } : {};
}
/** How identifier lookups narrow while serving-time personal-data redaction is on. */
const redactedIdentifiers =
  'Personal-data redaction is on: name searches require both lastName and firstName, or a Unique ID; nameMatch prefix and city or ZIP filters are rejected, city and ZIP are withheld, and both faa_airmen_check_medical_status and includeMedicalBreakdown=true on faa_airmen_count_airmen are unavailable. The operator turns it off with FAA_AIRMEN_REDACT_PII=false.';
/** Read packaged references without opening or initializing a mirror; `redacted` adds the redaction rule to identifiers. */
export function staticReference(topic: ReferenceTopic, redacted = false): ReferenceEntry[] {
  if (topic === 'certificate_types')
    return Object.entries(types).map(([code, description]) => ({
      code,
      description,
      guidance: code === 'F' ? `${revision} ${INSTRUCTOR_DATE}` : revision,
      sourceUrls:
        code === 'F'
          ? [
              FAA_SOURCE_URL,
              inquiry,
              'https://www.ecfr.gov/current/title-14/section-61.19',
              'https://www.ecfr.gov/current/title-14/section-61.197',
            ]
          : [FAA_SOURCE_URL],
    }));
  if (topic === 'certificate_levels')
    return Object.entries(levels).flatMap(([certificateType, values]) =>
      Object.entries(values).map(([code, description]) => ({
        code,
        description,
        certificateType,
        guidance: revision,
        sourceUrls: [FAA_SOURCE_URL],
      })),
    );
  if (topic === 'ratings')
    return Object.entries(ratings).map(([code, description]) => {
      const detail = ownValue(ratingGuidance, code);
      return {
        code,
        description,
        ...obsoleteRating(code),
        guidance: detail?.guidance ?? revision,
        sourceUrls: detail ? [...detail.sourceUrls] : [FAA_SOURCE_URL],
      };
    });
  if (topic === 'identifiers')
    return [
      {
        code: 'identifiers',
        guidance: `${revision} Unique IDs are opaque A or C plus seven digits, preserving leading zeros; they are not certificate numbers. Resolve names with faa_airmen_verify_certificate mode name; collisions remain separate people. FIRST NAME includes middle names and LAST NAME may include suffixes. Name matching ignores periods, apostrophes and accents, treats commas as spaces and normalizes dash variants to hyphens. Try AE, OE or UE separately for umlauts. Results preserve source spelling. The default words mode matches whole leading words, so JOHN finds JOHN ROBERT and SMITH finds SMITH JR. Only a space separates words. nameMatch exact compares the whole field; prefix matches from its beginning, mid-word included. The FAA file holds only active certificates and omits airmen who withhold their address. Absence does not establish lack of certification. City and ZIP require operator opt-in. City matches the whole name, folding accents, spacing, punctuation and an initial ST, STE, FT or MT before another word. Five digits match a ZIP with or without an extension, while ZIP+4 matches the exact extension with or without a hyphen. Street addresses are never stored. Initialize offline data with faa-airmen-registry-mirror init and replace it with faa-airmen-registry-mirror refresh.${redacted ? ` ${redactedIdentifiers}` : ''}`,
        sourceUrls: [FAA_SOURCE_URL],
      },
    ];
  if (topic === 'medical_guidance')
    return [
      {
        code: 'medical_guidance',
        guidance:
          'FAA medical fields are informational and are not authoritative evidence of medical certification, fitness, or eligibility to operate. Medical validity depends on class, age, and the operation; no individual expiry or eligibility is calculated. Raw medical dates are MMYYYY and BasicMed dates YYYYMMDD. BasicMed has separate medical examination, course, and operating requirements; consult current FAA guidance.',
        sourceUrls: [
          'https://www.faa.gov/ame_guide/app_process/general/validity',
          'https://www.faa.gov/licenses_certificates/airmen_certification/basic_med',
        ],
      },
    ];
  return [];
}
