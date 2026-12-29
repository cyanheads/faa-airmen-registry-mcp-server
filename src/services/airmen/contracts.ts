/**
 * @fileoverview Public domain contracts for offline FAA registry queries.
 * @module services/airmen/contracts
 */
import type { MirrorStage } from './mirror-error.js';
import type { Provenance, SourceFamily } from './types.js';

/** A documented code, or an unrecognized source code retained verbatim. */
export interface Code {
  code: string;
  description?: string;
}
/** Safe source identity projection; no street or medical fields. */
export interface Identity {
  city?: string;
  country?: string;
  firstName: string;
  lastName: string;
  region?: string;
  state?: string;
  zipCode?: string;
}
/** All distinct safe BASIC and certificate identity variants. */
export interface IdentityVariant extends Identity {
  origin: 'basic' | 'certificate';
  sourceFamily: SourceFamily;
}
/** One person joined strictly by the opaque FAA Unique ID. */
export interface Airman extends Identity {
  identityVariants?: IdentityVariant[];
  sourceFamilies: SourceFamily[];
  uniqueId: string;
}
/** One nonblank positional source rating. */
export interface Rating extends Code {
  levelCode?: string;
  obsolete?: boolean;
  ordinal: number;
  raw: string;
}
/** Complete certificate with all positional ratings retained. */
export interface Certificate {
  legacyExpireDateRaw?: string;
  level?: Code;
  ratings: Rating[];
  recordId: string;
  sourceFamilies: SourceFamily[];
  type: Code;
  typeRatings: Rating[];
}
/** Informational fields only; raw dates retain their source format. */
export interface MedicalRecord {
  basicMedCmecDateRaw?: string;
  basicMedCourseDateRaw?: string;
  medicalClass?: Code;
  medicalDateRaw?: string;
  medicalExpireDateRaw?: string;
  sourceFamilies: SourceFamily[];
}
/** Name comparison modes; `words`, the first, is the default for name searches. */
export const NAME_MATCHES = ['words', 'exact', 'prefix'] as const;
/** Whole leading words, the whole field, or the field's beginning. */
export type NameMatch = (typeof NAME_MATCHES)[number];
/** Shared name/location inputs before semantic normalization. */
export interface NameInput {
  city?: string;
  firstName?: string;
  lastName?: string;
  nameMatch?: NameMatch;
  state?: string;
  zipCode?: string;
}
/** Flat public selector, validated into one unambiguous internal arm. */
export interface IdentityInput extends NameInput {
  mode: 'id' | 'name';
  uniqueId?: string;
}
/** Bounded person/reference pagination. */
export interface Paging {
  limit?: number;
  offset?: number;
}
/** Every requested credential must occur on one certificate. */
export interface CredentialInput {
  certificateLevel?: string;
  certificateType?: string;
  ratingCodes?: string[];
  typeRatings?: string[];
}
/** General certificate lookup arguments. */
export interface VerifyInput extends IdentityInput, Paging, CredentialInput {}
/** Primary geography stored on each BASIC identity. */
export const GEOGRAPHIES = ['state', 'region', 'country'] as const;
/** Group the releasable population by one geography axis. */
export interface CountInput extends CredentialInput {
  groupBy: (typeof GEOGRAPHIES)[number];
  includeMedicalBreakdown?: boolean;
  state?: string;
}
/** Presence flags for one stored record per airman, without date values. */
export interface MedicalCohort {
  basicMedCmecDate: boolean;
  basicMedCourseDate: boolean;
  code: string | null;
  count: number;
  medicalClass?: Code;
  medicalDate: boolean;
  medicalExpireDate: boolean;
}
/** Counts describe distinct Unique IDs, each contributing to exactly one bucket. */
export type CountData = {
  groups: { code: string; count: number }[];
  medicalBreakdown?: MedicalCohort[];
  totalCount: number;
} & (
  | { groupBy: 'state'; noState: number }
  | { groupBy: 'region'; noRegion: number }
  | { groupBy: 'country'; noCountry: number }
);
/** Instructor search requires a name, location, or rating constraint. */
export interface InstructorInput extends NameInput, Paging {
  instructorType?: 'flight' | 'ground' | 'both';
  ratingCodes?: string[];
}
/** Reference vocabularies and operational guidance topics. */
export const REFERENCE_TOPICS = [
  'certificate_types',
  'certificate_levels',
  'ratings',
  'type_ratings',
  'identifiers',
  'medical_guidance',
  'mirror_status',
] as const;
/** One reference vocabulary or operational guidance topic. */
export type ReferenceTopic = (typeof REFERENCE_TOPICS)[number];
/** Reference lookup arguments. */
export interface ReferenceInput extends Paging {
  filter?: string;
  topic: ReferenceTopic;
}
/** Sourced reference entry. */
export interface ReferenceEntry extends Code {
  certificateType?: string;
  guidance?: string;
  obsolete?: boolean;
  sourceUrls: string[];
}
/** Caller-visible diagnostic state without filesystem paths. */
export interface ReferenceMirrorStatus {
  lastRefreshFailure?: MirrorStage;
  provenance?: Provenance;
  refreshState: 'idle' | 'running' | 'failed' | 'unreadable';
  state: 'missing' | 'ready' | 'unavailable';
}
/** Normalized filter values echoed independently from domain output. */
export type AppliedFilters = Record<string, string | number | string[]>;
/** Provenance fields that interpret or cite one result; mirror_status returns the full record. */
export type CallProvenance = Pick<
  Provenance,
  | 'sourceName'
  | 'snapshotMonth'
  | 'ageDays'
  | 'ageBasis'
  | 'stale'
  | 'staleAfterDays'
  | 'generationId'
  | 'includeLocation'
>;
/** Mandatory enrichment shared by every single lookup. */
export interface SingleEnrichment {
  appliedFilters: AppliedFilters;
  notice: string;
  /** The serving mode, never a property of the snapshot, so it stays outside provenance. */
  piiRedacted: boolean;
  provenance: CallProvenance | null;
}
/** Mandatory enrichment shared by every list, including empty pages. */
export interface ListEnrichment extends SingleEnrichment {
  atPagingCap: boolean;
  hasMore: boolean;
  nextOffset: number | null;
  returnedCount: number;
  totalCount: number;
}
/** Tool handlers render data and write enrichment independently. */
export interface QueryResult<T, E extends SingleEnrichment = SingleEnrichment> {
  data: T;
  enrichment: E;
}
/** Complete person/certificate search results. */
export interface CertificateMatch {
  airman: Airman;
  certificates: Certificate[];
}
/** Complete qualifying instructor certificates. */
export interface InstructorMatch {
  airman: Airman;
  instructorCertificates: Certificate[];
}
/** Complete remote pilot certificates. */
export interface RemotePilotMatch {
  airman: Airman;
  remotePilotCertificates: Certificate[];
}
/** A missing identity is a successful lookup. */
export interface RatingsData {
  airman?: Airman;
  certificates?: Certificate[];
  found: boolean;
}
/** Medical absence remains distinct from person absence. */
export interface MedicalData {
  airman?: Airman;
  disclaimer: string;
  found: boolean;
  hasReportedMedicalFields?: boolean;
  medicalRecords?: MedicalRecord[];
}
/** Static and dynamic references share the same output shape. */
export interface ReferenceData {
  entries: ReferenceEntry[];
  mirrorStatus?: ReferenceMirrorStatus;
  topic: ReferenceTopic;
}
