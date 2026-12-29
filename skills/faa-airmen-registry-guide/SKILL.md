---
name: faa-airmen-registry-guide
description: Use for faa_airmen_* certificate and rating checks, monthly snapshot counts or published annual FAA statistics. Choose a population and reporting period, resolve aircraft models and alternative rating codes, distinguish a name miss from a credential miss and interpret flight instructor dates.
license: Apache-2.0
metadata:
  author: "cyanheads"
  version: "1.4"
---

## Scope

Keep the monthly releasable snapshot separate from the FAA’s annual statistics. For personal records, use these rules.

- Word findings as listings: "listed in the FAA releasable airmen snapshot for `<provenance.snapshotMonth>`", never "verified", "current", or "licensed". When `provenance.stale` is true, say the snapshot is older than the operator's freshness threshold.
- For an authoritative answer, such as a hiring, insurance, or legal decision or a miss the user disputes, point the user to the FAA's own airmen certification services (https://www.faa.gov/licenses_certificates/airmen_certification).
- The records carry names, state, region, country, certificate types and levels, ratings, type ratings, and a raw certificate date. They carry no certificate number, date of birth, street address, certificate limitations, or flight-review or recurrent-training dates. If the user offers a certificate number, ask for the person's name.
- When responses carry `piiRedacted: true` (the public hosted instance does), this is a lookup for one fully named person, not a directory. Lists of instructors or remote pilots by state, rating, or partial name are refused, and so is medical data. Tell the user that rather than retrying with looser filters. Only the operator's setting changes it.

For monthly snapshot counts, use `faa_airmen_count_airmen` directly. It counts each person once at their primary address, including when redaction is on. For example, to count ATPs with a 737 type rating by state, send `{"groupBy":"state","certificateType":"P","certificateLevel":"A","typeRatings":["B-737"]}`. Reconcile `state`, `region` or `country` groups with `noState`, `noRegion` or `noCountry` respectively. Keep FAA country spellings separate, even historical or shortened labels. A state filter restricts country results to `USA`. Someone with a blank state can still have an FAA region.

For medical reporting counts, first check `piiRedacted`. Only when it is false can you request `includeMedicalBreakdown: true`. Sum rows by geography, including `code: null` for missing geography. The flags describe one record per person. A missing date does not establish a lapse, and a reported date does not establish fitness.

## Identifiers

- **Unique ID** (A or C plus seven digits) appears on every `airman` in the results of `faa_airmen_verify_certificate`, `faa_airmen_search_instructors`, and `faa_airmen_verify_remote_pilot`. Any of them feeds `faa_airmen_get_type_ratings`, `faa_airmen_check_medical_status`, or the `id` mode of either verify tool. Carry it forward instead of re-searching by name.
- **Codes** (certificate type and level letters, rating codes) come from `faa_airmen_list_reference`. **Type-rating designators** come from its `type_ratings` topic with a `filter` such as `737`.

## Gates

### Choose the FAA table before reporting a total

Use `faa_airmen_get_statistics` without a mirror for published annual figures. Omit `certificate` to discover reusable categories. For 2016–2025, choose `held` for year-end holdings or `issued` for original issuances. For year-end `average_age`, use 2001–2025. Only these series take inclusive year bounds.

For all-category private, commercial or airline transport totals use Table 5, for example `{"measure":"held_by_state","certificate":"airline_transport"}`. It covers December 31, 2025 only. Omit state and distinguish `Total` (188,656) from `United States--Total` (182,983). Table 1's Airplane group reports 181,742. `AK` selects the Alaskan Region total because the FAA gives no separate state row.

Follow `nextOffset` (25 observations by default). Cite the workbook URL, table, period, group, area and units. The workbook’s NOTES sheet defines active airplane pilots as holders of both an airman certificate and a valid medical certificate. Table 1, note 5 explains how the FAA counts glider pilots without a current medical. Table 14 counts cumulative ratings for dispatchers, mechanics, repairmen, parachute riggers and ground instructors under 70. Preserve `N/Ap` and numeric zero separately. Never sum overlapping totals or infer coverage from the monthly file.

### Resolve a model before filtering

Search `faa_airmen_list_reference` with `{"topic":"type_ratings","filter":"MD-88"}` to find `DC-9`. The reference also matches substrings without spaces or hyphens. Only observed codes appear. Check the holder and conditions where the FAA lists models. For 525, distinguish `CE-525` (SIC required) from `CE-525S` (single pilot). A whole model name in an unknown `typeRatings` filter can return several suggestions in `invalid_filter`. Choose the applicable designator explicitly. Never infer privileges from a model.

### Translate shorthand before filtering

An `invalid_filter` response calls for correcting the credential filter before drawing a conclusion about the person. Use the reference topics for the FAA codes behind common shorthand.

| User says | Send |
|:--|:--|
| CFI | `certificateType` `F`; the alias `CFI` is also accepted |
| CFII | any one of `INSTA`, `INSTH`, `INSTI`, `INSTP` on an F certificate (see the next gate) |
| MEI | `AME` or `ASME` on an F certificate (see the next gate) |
| Ground instructor advanced / instrument / basic | `ADV`, `INST`, `BASIC` on a G certificate |
| ATP | `certificateType` `P` with `certificateLevel` `A`; `certificateType` `ATP` is rejected |
| A 737 type rating | `B-737`. The server also resolves `B737` when only that designator matches. |

A pilot's instrument rating is the same code on the P certificate (`C/INSTA` reads as instrument airplane at commercial level), so a bare `INSTA` on `faa_airmen_verify_certificate` also matches pilots who are not instructors. Send CFII and MEI codes there with `certificateType` `F`. On `faa_airmen_search_instructors`, use `instructorType` `flight` or `both`; a G certificate carries none of these codes.

### One call ANDs its codes

All codes in one `ratingCodes` or `typeRatings` list must sit on the same certificate. A credential with alternative codes therefore takes one call per alternative. Check MEI as one call with `AME` and another with `ASME`, and CFII as up to four calls. Report a credential as unlisted only after every alternative returns zero.

### Name matching misses quietly

- Keep the default `words` match and pass the names as the user gives them. The FAA first-name field usually includes the middle name, so `exact` with a plain "First Last" misses nearly everyone. Use `exact` only with a value copied from a result.
- If the notice flags a name or city with no letters or digits, check for a placeholder. `*` and `?` are literal. Get the spelling from the FAA record before drawing a conclusion.
- Apostrophes and periods are ignored in comparisons. One search covers both `O'Brien` and `OBrien`. Hyphens still join words, so `Smith` and `Smith-Jones` are distinct in whole-word searches. Accents fold away, typographic dashes match hyphens and commas separate words. For Ä, Ö or Ü also try AE, OE or UE.
- With location enabled and redaction off, compare whole cities. Spaces, accents and punctuation fold away. Initial St, Ste, Ft and Mt expand before another word. A punctuation-only city stays literal.
- Empty form selectors (`""`) act like omitted `nameMatch` (default `words` for names) and `instructorType` (default `both`). Omit nonblank `nameMatch` in ID mode.
- `words` matches whole leading words only. A partial word (`JOH`), a nickname (`BOB` for `ROBERT`), a middle name alone (someone who goes by it), or a middle initial against a full middle name returns nothing. Ask the user for the legal first and last name.
- Several candidates are several people. Narrow with `state` or the credential the user named, or ask the user for a detail that tells them apart. Never pick one and never merge them.

### Stop rule for a negative

Before reporting a credential as unlisted, check the following.

1. Read the zero-result `notice`. On `faa_airmen_verify_certificate` it says how many people the name matched without the credential filters, and on `faa_airmen_search_instructors` how many instructors of the requested type the name and location filters matched without `ratingCodes`. That separates a name miss from a credential miss.
2. Confirm every code and designator against `faa_airmen_list_reference`.
3. Run every alternative code (previous gate).
4. Follow `nextOffset` while `hasMore` is true. Request up to 500 entries per page. If `provenance.generationId` changes, discard the partial walk and restart at offset 0. An operator can enforce strict bounds with `FAA_AIRMEN_CLAMP_LIMITS=false`. If `atPagingCap` is true, narrow the filters and report any remaining gap.

Even then, report "not listed in this snapshot", never "does not hold". The FAA file holds only active certificates and omits airmen who withhold their address. Never infer why one person is absent.

### Interpret flight instructor dates

For flight instructors (`F`) only, `legacyExpireDateRaw` (MMDDYYYY) records certificate expiration for certificates issued before December 1, 2024. Those issued on or after that date have no expiration under [14 CFR 61.19(d)](https://www.ecfr.gov/current/title-14/section-61.19). The field then indicates the end of the [61.197](https://www.ecfr.gov/current/title-14/section-61.197) recent experience period. The file omits issue dates. Never infer the issue date, applicable rule or currency from this value. Experience may have been renewed or reestablished since. Confirm with [FAA Airmen Inquiry](https://amsrvs.registry.faa.gov/airmeninquiry/).

### Read each rating at its own level

Every rating and type-rating slot has the raw form `level/code`, and the level belongs to that slot. On a pilot certificate it can differ from the certificate's level. An ATP (level `A`) certificate carrying `A/AMEL` and `C/ASEL` lists multiengine land at ATP level and single-engine land at commercial level. Report each rating with its own level. A level-qualified filter (`A/B-737`) matches only slots at that level, and `certificateLevel` constrains the certificate, not its slots.

If a qualified code returns `invalid_filter`, check the code and try it bare to see the recorded levels. Type ratings use pilot levels A, C, P, V, T and S. Ordinary ratings also accept rigger levels and certificate type letters. An undocumented letter works only for a code observed with that letter in the same rating category.

### Use the tool that returns the whole record

- A person's complete credential set, pilot and non-pilot certificates alike, comes from `faa_airmen_verify_certificate` in `id` mode.
- `faa_airmen_get_type_ratings` returns only certificates from the FAA pilot files. It is empty for someone whose certificates are all non-pilot ones, such as ground instructor or mechanic.
- `faa_airmen_verify_remote_pilot` returns only remote pilot (U) certificates, and `faa_airmen_search_instructors` only the qualifying F and G certificates. When the question goes beyond what those tools cover, follow up in `id` mode.
