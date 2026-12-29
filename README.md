<div align="center">
  <h1>@cyanheads/faa-airmen-registry-mcp-server</h1>
  <p><b>Search FAA airmen certificates, ratings, and informational medical records via MCP. STDIO or Streamable HTTP.</b>
  <div>8 Tools</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.5.0-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/faa-airmen-registry-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.6.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/faa-airmen-registry-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/faa-airmen-registry-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.5.0-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/faa-airmen-registry-mcp-server/releases/latest/download/faa-airmen-registry-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22faa-airmen-registry-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Ffaa-airmen-registry-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

<div align="center">

**Public Hosted Server:** [https://faa-airmen-registry.caseyjhand.com/mcp](https://faa-airmen-registry.caseyjhand.com/mcp)

</div>

---

## Overview

FAA airmen certification records from the [Releasable Airmen Database](https://www.faa.gov/licenses_certificates/airmen_certification/releasable_airmen_download), served from a local snapshot. Resolve names to separate identity candidates, read pilot and non-pilot certificates with their ordered ratings, find flight and ground instructors and remote pilots, and read informational medical fields.

Runs over stdio or Streamable HTTP, locally or at the hosted endpoint above. Self-hosted operators initialize the snapshot with the lifecycle CLI and can schedule subsequent refreshes on HTTP deployments. Registry lookups work offline. The packaged annual FAA statistics work before initialization.

### Tools

| Tool | Description |
|:---|:---|
| `faa_airmen_verify_certificate` | Find identity candidates by name or FAA Unique ID, optionally narrowed by certificate type, level, and ratings, and read their complete certificate records |
| `faa_airmen_get_type_ratings` | Read a person's pilot, flight instructor, remote pilot, and flight engineer certificates with their aircraft type, category/class, and instrument ratings |
| `faa_airmen_check_medical_status` | Read informational medical and BasicMed fields without assessing fitness or eligibility |
| `faa_airmen_search_instructors` | Find flight and ground instructor records by name, state, and ratings |
| `faa_airmen_verify_remote_pilot` | Find releasable remote pilot certificate records by name or Unique ID |
| `faa_airmen_list_reference` | Read codes, interpretation guidance, observed type designators, and mirror status |
| `faa_airmen_count_airmen` | Count distinct people by primary state, FAA region or country, optionally filtered by credentials, without returning personal records |
| `faa_airmen_get_statistics` | Read published annual holdings, original issuances, average ages and geographic totals |

## Capability reference

### `faa_airmen_verify_certificate` <sub>tool</sub>

- `mode: "name"` requires `lastName` and, by default, `firstName`. With redaction off `firstName` is optional. Filters for `state`, `city`, and `zipCode` narrow it. `nameMatch` applies to each supplied name field: `words` (default) matches whole leading words, so `JOHN` finds the FIRST NAME `JOHN ROBERT` (FAA first names usually include middle names) and `SMITH` finds the LAST NAME `SMITH JR`; only a space separates words, so `SMITH` does not find `SMITH-JONES`. `exact` compares the whole field, and `prefix` matches from its beginning, mid-word included
- Name comparisons ignore accents, apostrophes and periods. Commas separate words and typographic dashes match hyphens. For Ä, Ö or Ü also try AE, OE or UE. Empty form values (`""`) for `nameMatch` or `instructorType` act like omitted selectors, including `nameMatch` in ID mode. Required selectors still reject blanks.
- With location enabled and redaction off, city matching compares the whole city ignoring accents, punctuation and spaces. Initial St, Ste, Ft and Mt expand before another word, so `St.Louis` finds `Saint Louis`. Five ZIP digits include ZIP+4 extensions. Nine select one extension with or without the hyphen.
- `mode: "id"` takes one `uniqueId`, an opaque A or C plus seven digits that is not a certificate number, and rejects name and location fields
- `certificateType` (a type letter, its reference topic `certificate_types` description such as `remote pilot` or `flight_instructor` in any case, or `CFI`) selects people but returns all their certificates; people sharing a name stay separate candidates
- `certificateLevel` (one letter from reference topic `certificate_levels`; requires `certificateType`), `ratingCodes` (1–11 codes from topic `ratings`), and `typeRatings` (1–11 designators from topic `type_ratings`, such as `B-737`) narrow candidates further. Every requested credential must sit on one certificate, and matches still return all their certificates. Repeats collapse. A bare code or designator matches any level, and `level/code` only that slot's level: `A/B-737` is a type rating held at ATP level, while `certificateLevel: "A"` with `B-737` asks for an ATP certificate carrying it at any level, `C/B-737` included
- Use the CFII and MEI codes listed under `faa_airmen_search_instructors`. An unrecognized code returns `invalid_filter` with recovery guidance. Documented and observed rating codes are searchable. A type designator such as `B737` resolves to its published spelling when the match is unique.
- For `typeRatings`, documented slot levels are `A`, `C`, `P`, `V`, `T` and `S`. For `ratingCodes`, they also include rigger levels and all certificate type letters. Other letters work only when the snapshot records that level for the same kind of rating and code. If the level is unknown, send the bare code.
- A zero result with credential filters says how many people the name search matches without them, so a name miss reads apart from a credential miss
- On a miss, the notice flags any name or city that contains no letters or digits after normalization. Punctuation left in the search key matches literally.
- With `FAA_AIRMEN_REDACT_PII` on (the default), name mode needs both `lastName` and `firstName` and refuses `nameMatch: "prefix"`, `city`, and `zipCode` with `pii_redacted`; city and ZIP are omitted from results

---

### `faa_airmen_count_airmen` <sub>tool</sub>

Group distinct people by `state`, `region` or `country`. To count ATPs with a 737 type rating in each state, send `{"groupBy":"state","certificateType":"P","certificateLevel":"A","typeRatings":["B-737"]}`. The certificate filters must match one certificate. Each person contributes once, using their primary BASIC record, and the corresponding `noState`, `noRegion` or `noCountry` count reconciles the groups with the total. The tool works with redaction on.

Country groups preserve FAA text, including historical names and truncations. A `state` filter restricts matches to primary US addresses, so only `USA` can appear when grouping those matches by country. An FAA region can span multiple countries.

With redaction off, add `"includeMedicalBreakdown":true` to count combinations of reported medical class and the presence of four medical and BasicMed dates. Each person contributes one record, preferring the pilot file. Rows with `code: null` reconcile to `noState`, `noRegion` or `noCountry`. The counts carry no raw dates and say nothing about validity or fitness.

---

### `faa_airmen_get_statistics` <sub>tool</sub>

Use the packaged [2025 U.S. Civil Airmen Statistics](https://www.faa.gov/data_research/aviation_data_statistics/civil_airmen_statistics) offline without a mirror. Omit `certificate` to discover categories for the required `measure`. Reuse a returned selector such as `airline_transport` instead of a registry letter.

| Measure | FAA table | Period and filters |
|:---|:---|:---|
| `held` | 1 | Year-end holdings, 2016–2025 |
| `issued` | 17 | Calendar-year original issuances, 2016–2025, excluding additional certificates |
| `average_age` | 13 | Year-end average age in years, 2001–2025 |
| `held_by_state` | 5, 14 | December 31, 2025 only. Optional two-letter `state`. `AK` selects the Alaskan Region total because there is no separate Alaska row |

Only the three series accept inclusive `fromYear` and `toYear` within their published ranges. For all-category private, commercial or airline transport holdings, use Table 5 without a state. For example, `{"measure":"held_by_state","certificate":"airline_transport"}` returns 188,656 for `Total` (including outside the US) and 182,983 for `United States--Total`. Table 1 reports 181,742 in the Airplane group.

Keep published totals separate even when tables differ. The workbook’s NOTES sheet defines active airplane pilots as holders of both an airman certificate and a valid medical certificate. Table 1, note 5 explains how the FAA counts glider pilots without a current medical. Table 14 counts cumulative dispatcher, mechanic, repairman, parachute rigger and ground instructor ratings for holders under 70. Preserve `N/Ap` separately from zero. Cite `sourceUrl`, table, period, group, area and unit. Snapshot `provenance` is null. The populations and dates differ, so never derive a snapshot coverage percentage.

---

### `faa_airmen_get_type_ratings` <sub>tool</sub>

- One `uniqueId` from a `faa_airmen_verify_certificate`, `faa_airmen_search_instructors`, or `faa_airmen_verify_remote_pilot` result; returns every certificate from the FAA pilot files (pilot, flight instructor, authorized aircraft instructor, remote pilot, flight engineer) with ordered `ratings` and `typeRatings` slots, each keeping its `raw` value, `ordinal`, and `code`
- Ground instructor, mechanic, and other non-pilot certificates are not included; `faa_airmen_verify_certificate` in `mode: "id"` returns every certificate
- `found: false` for an unknown ID; a known person with only non-pilot certificates gets an empty `certificates` array

---

### `faa_airmen_check_medical_status` <sub>tool</sub>

- One `uniqueId` from a `faa_airmen_verify_certificate`, `faa_airmen_search_instructors`, or `faa_airmen_verify_remote_pilot` result; returns each distinct reported medical record: `medicalClass`, `medicalDateRaw` and `medicalExpireDateRaw` (normally MMYYYY), and the BasicMed course and checklist dates (normally YYYYMMDD)
- `found` separates an unknown ID from a known person, and `hasReportedMedicalFields: false` means nothing was reported, never an adverse finding. Every result carries a `disclaimer`: the fields are informational, not evidence of fitness or eligibility
- With `FAA_AIRMEN_REDACT_PII` on (the default), every call is refused with `pii_redacted`

---

### `faa_airmen_search_instructors` <sub>tool</sub>

- With redaction off, supply at least one of `lastName`, `firstName`, `state`, `city`, `zipCode`, or `ratingCodes`; `instructorType` is `flight` (F), `ground` (G), or `both` (default)
- `ratingCodes` takes 1–11 codes from reference topic `ratings`, all required on the same certificate; repeats collapse. A bare code matches any source level, and `level/code` (the `raw` form results return, such as `F/INSTA`; the level is one letter) only that level. CFII is `INSTA`, `INSTH`, `INSTI`, or `INSTP` on F and MEI is `AME` or `ASME`; `INST`, `ADV`, and `BASIC` occur only on G
- A zero result that sent `ratingCodes` with a name or location filter counts the instructors of the requested type those filters match without the codes: a positive count points to the rating codes, zero to the name and location filters. A rating-codes route after `CFII`, `MEI`, or one of their codes also names the alternatives; after an `instructorType: "ground"` search it says to send them with `flight` or `both`, since all of them sit on F
- With `FAA_AIRMEN_REDACT_PII` on (the default), every instructor search needs both `lastName` and `firstName`, and `nameMatch: "prefix"`, `city`, and `zipCode` are refused with `pii_redacted`; city and ZIP are omitted from results
- Matches carry their complete qualifying `instructorCertificates`. For flight instructors (`F`) only, `legacyExpireDateRaw` (MMDDYYYY) records certificate expiration for certificates issued before December 1, 2024. Those issued on or after that date have no expiration under [14 CFR 61.19(d)](https://www.ecfr.gov/current/title-14/section-61.19). The field then indicates the end of the [61.197](https://www.ecfr.gov/current/title-14/section-61.197) recent experience period. The file omits issue dates. Never infer the issue date, applicable rule or currency from this value. Experience may have been renewed or reestablished since. Confirm with [FAA Airmen Inquiry](https://amsrvs.registry.faa.gov/airmeninquiry/).

---

### `faa_airmen_verify_remote_pilot` <sub>tool</sub>

- Same `mode`, `uniqueId`, and name selectors as `faa_airmen_verify_certificate`; returns only people holding U certificates, with all of them in `remotePilotCertificates`
- With `FAA_AIRMEN_REDACT_PII` on (the default), the same name restrictions apply: both names required, and `nameMatch: "prefix"`, `city`, and `zipCode` refused with `pii_redacted`
- Certificate presence doesn't establish Part 107 recurrent-training currency or operating authority

---

### `faa_airmen_list_reference` <sub>tool</sub>

- `topic` is `certificate_types`, `certificate_levels`, `ratings`, `type_ratings`, `identifiers`, `medical_guidance`, or `mirror_status`; the four vocabulary topics take a case-insensitive `filter` of up to 80 characters
- Vocabulary filters match substrings across code and description, and within each field ignoring spaces and hyphens (`B737`, `multi-engine`). A lone hyphen stays literal.
- Static topics and `mirror_status` work before initialization. `type_ratings` lists only observed designators. Search by civil model (`MD-88` → `DC-9`) and check the holder and conditions from [FAA Figure 5-88](https://registry.faa.gov/TypeRatings/) where available. Model 525 distinguishes `CE-525` (second in command required) from `CE-525S` (single pilot). An unknown `typeRatings` value matching a whole model name can suggest observed designators in `invalid_filter`. Choose explicitly.
- `mirror_status` returns `mirrorStatus.state` (`missing`, `ready`, `unavailable`), `refreshState` (`idle`, `running`, `failed`, or `unreadable` when `REFRESH.json` can't be read or isn't a valid refresh record; removing it is safe, and the next refresh rewrites it), `lastRefreshFailure` (the stage of a refresh that didn't complete, such as `acquisition`, `validation`, `disk`, `cancelled`, `timeout`, or `interrupted` for one whose process ended without recording a result), and the latest generation's provenance, without filesystem paths
- The full `mirrorStatus.provenance` can include `fileCreationDate`, `uploadDate` and `nextUploadDate` from the FAA page at import. See [Snapshot dates](./docs/snapshot.md#snapshot-dates).

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

FAA-specific:

- Offline SQLite lookups over the four monthly source files (`PILOT_BASIC`, `NONPILOT_BASIC`, `PILOT_CERT`, `NONPILOT_CERT`), joined by FAA Unique ID, keeping every distinct certificate and differing identity variant
- Street addresses are discarded before anything is stored. City and ZIP import, output, and filtering need `FAA_AIRMEN_INCLUDE_LOCATION=true`. State filtering is always available.
- Serving-time redaction is on by default (`FAA_AIRMEN_REDACT_PII`, only `false` turns it off): name searches need first and last name, `prefix` matching and city/ZIP filters are refused, city and ZIP are omitted from output, and `faa_airmen_check_medical_status` refuses every call. `faa_airmen_count_airmen` also refuses `includeMedicalBreakdown: true`. Refusals carry the reason `pii_redacted`, every successful response carries `piiRedacted`, and the mirror import is unaffected
- The `faa-airmen-registry-mirror` CLI downloads and validates each snapshot into an immutable generation; a failed refresh leaves the last complete one serving
- The FAA file holds only active certificates and excludes airmen who withhold their address. It omits certificate numbers and recurrent-training dates. Neither presence nor absence proves current privileges or explains an individual miss. Use the [FAA’s official services](https://www.faa.gov/licenses_certificates/airmen_certification) for authoritative answers.

Agent-friendly output:

- Provenance on every snapshot-backed response: source name, snapshot month, source age with a `stale` flag, generation ID, and the generation's location import policy, plus the normalized `appliedFilters`; `faa_airmen_list_reference` topic `mirror_status` returns the full record, including hashes, row counts, and source-quality warning counts
- List tools default to 10 complete people or reference entries, or 25 annual observations. A `limit` above 500 returns up to 500 with a notice. Follow `nextOffset` while `hasMore` is true, including past 10,000. If `provenance.generationId` changes, restart at offset 0. In strict mode, `atPagingCap: true` means you need narrower filters to reach the remaining entries.
- A published Agent Skill, `faa-airmen-registry-guide`, served over MCP as `skill://faa-airmen-registry-guide/SKILL.md` and shipped in the plugin, npm package, `.mcpb`, and image: mapping CFII, MEI, ATP, and type-rating shorthand to codes, one call per alternative code, name matches that miss silently, reading each rating at its own level, and the stop rule before reporting a credential absent
- Typed failures that name the next call: `mirror_missing`, `location_access_disabled`, `pii_redacted`, `invalid_filter`, and the other declared reasons each carry a recovery step. A validation failure names the field and its expected form (`state must be a two-letter USPS state, territory, or military code.`), never the value, and empty pages still return totals and guidance

## Getting started

Connect to the hosted instance, no install or snapshot:

```sh
claude mcp add --transport http faa-airmen-registry-mcp-server https://faa-airmen-registry.caseyjhand.com/mcp
```

The hosted instance runs with redaction on: name searches need both first and last names, `nameMatch: "prefix"` and city/ZIP searches are refused, and medical lookups and medical breakdowns are unavailable. Whole leading words remain supported by the default `words` matching. For the full surface, self-host with `FAA_AIRMEN_REDACT_PII=false`.

For local registry queries, initialize the snapshot first. Annual statistics and static references skip this step.

```sh
export FAA_AIRMEN_MIRROR_DIR="$HOME/.local/share/faa-airmen-registry-mcp-server"
npx -y --package @cyanheads/faa-airmen-registry-mcp-server faa-airmen-registry-mirror init
```

`init` downloads the FAA archive (about 57 MB) and builds a ~1.75 GB snapshot in about 12 minutes; allow about 3 GB of disk. Point the MCP client at the same `FAA_AIRMEN_MIRROR_DIR`, and set `FAA_AIRMEN_REDACT_PII=false` on a personal install that wants the full surface. Refreshing, pruning old generations, and keeping city and ZIP are covered in [docs/snapshot.md](./docs/snapshot.md).

Then add it to Claude Code with the same snapshot directory:

```sh
claude mcp add faa-airmen-registry-mcp-server -e FAA_AIRMEN_MIRROR_DIR="$FAA_AIRMEN_MIRROR_DIR" -- npx -y @cyanheads/faa-airmen-registry-mcp-server
```

For other clients, add this to the MCP config file:

```json
{
  "mcpServers": {
    "faa-airmen-registry-mcp-server": {
      "command": "npx",
      "args": ["-y", "@cyanheads/faa-airmen-registry-mcp-server"],
      "env": { "FAA_AIRMEN_MIRROR_DIR": "/absolute/path/to/airmen-mirror" }
    }
  }
}
```

For Docker, Streamable HTTP, or a source build, see [Running the server](#running-the-server).

## Configuration

| Variable | Description | Default |
|:---|:---|:---|
| `FAA_AIRMEN_MIRROR_DIR` | Persistent snapshot directory, shared by the CLI and the server. | Platform user-data directory plus `faa-airmen-registry-mcp-server` |
| `FAA_AIRMEN_INCLUDE_LOCATION` | `true` opts in to city and ZIP import, and to output and filtering when `FAA_AIRMEN_REDACT_PII=false`; `false` disables them. | `false` |
| `FAA_AIRMEN_REDACT_PII` | Serving-time redaction, on by default; only `false` (any case) turns it off, and any other value leaves it on. Never changes what the mirror imports. | `true` |
| `FAA_AIRMEN_CLAMP_LIMITS` | Allow offsets above 10,000 and reduce limits above 500 to 500 with a notice. Set `false` to reject either excess with `invalid_filter`. | `true` |
| `FAA_AIRMEN_STALE_AFTER_DAYS` | Source-age warning threshold, integer 1–366; never a credential verdict. | `45` |
| `FAA_AIRMEN_REFRESH_CRON` | Optional refresh schedule for HTTP deployments. See [snapshot operations](./docs/snapshot.md). | Unset |
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_HOST` | HTTP bind address. | `127.0.0.1` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
| `MCP_HTTP_ENDPOINT_PATH` | HTTP endpoint path. Use a literal path such as `/mcp`. | `/mcp` |
| `MCP_PUBLIC_URL` | Public HTTP(S) base URL. Omit user information, query parameters, and fragments. | Unset |
| `MCP_SESSION_MODE` | HTTP session mode: `stateless`, `stateful`, or `auto`; a meaningful value overrides the server's `stateless` declaration. | `stateless` |
| `MCP_AUTH_MODE` | Authentication: `none`, `jwt`, or `oauth`. | `none` |
| `MCP_LOG_LEVEL` | Log level (`debug`, `info`, `warning`, `error`, etc.). | `info` |
| `OTEL_ENABLED` | Enable [OpenTelemetry](https://github.com/cyanheads/mcp-ts-core/tree/main/docs/telemetry). | `false` |
| `MCP_USAGE_REPORTING` | **Off unless set to `true`.** Opt in to a daily summary of tool-call counts, failure types, and latency. Reports exclude argument values, results, and error messages, and respect `DO_NOT_TRACK`. See [Usage reports](#usage-reports). | Unset (off) |

See [`.env.example`](./.env.example) for the common framework overrides. Framework storage settings don't relocate the FAA snapshot.

When failed-call payload logging is enabled, the server redacts `firstName`, `lastName`, `uniqueId`, `city`, and `zipCode` by key regardless of the serving-time privacy setting.

### Usage reports

Usage reports are **off by default**. Set `MCP_USAGE_REPORTING=true` to opt in. Any value of `DO_NOT_TRACK` other than `0`, `false`, `no`, or `off` keeps reports off.

When enabled, the server sends tool-call counts, failure types, latency, server and runtime versions, OS, and CPU architecture to `https://telemetry.cyanheads.com/v1/reports` daily and at shutdown. It identifies the installation by a keyed hash of a random ID. Reports exclude argument values, results, error messages, environment values, and hostnames. Set `MCP_USAGE_REPORTING_ENDPOINT` to send reports to your own receiver. [Full report format](https://github.com/cyanheads/mcp-ts-core/blob/main/framework-skills/api-telemetry/SKILL.md#usage-reports).

## Running the server

### Local development

Requires [Bun v1.5.0](https://bun.sh/) or higher (or Node.js v24+) and about 3 GB of persistent local storage for the snapshot; network access is needed only for `init` and `refresh`. Under Node, `better-sqlite3` loads prebuilt bindings for macOS, Linux, and Windows on x64 and arm64 with no compiler step. Execution is tested on macOS under Node and Bun.

- **Clone and install:**

  ```sh
  git clone https://github.com/cyanheads/faa-airmen-registry-mcp-server.git
  cd faa-airmen-registry-mcp-server && bun install
  cp .env.example .env
  # set FAA_AIRMEN_MIRROR_DIR, and FAA_AIRMEN_INCLUDE_LOCATION if you want city and ZIP
  # FAA_AIRMEN_REDACT_PII=false lifts serving-time redaction on a personal local install
  ```

- **Build, initialize the snapshot, and run:**

  ```sh
  # One-time build and snapshot
  bun run rebuild
  node --env-file=.env dist/cli/mirror.js init

  # Run the built server
  bun run start:stdio
  # or, on loopback at http://127.0.0.1:3010/mcp
  bun run start:http
  ```

  The CLI doesn't load `.env` itself; pass `--env-file=.env` or export the variables.

- **Run checks and tests:**

  ```sh
  bun run devcheck   # Lint, format, typecheck, security
  bun run test       # Vitest test suite
  bun run lint:mcp   # Validate MCP definitions against spec
  ```

### Docker

The image keeps its snapshot in `/data/airmen`, so initialize a named volume first; run the same command with `refresh`, `verify`, or `status` for maintenance, and with `prune` once every server container using the volume is stopped:

```sh
docker volume create faa-airmen-data
docker run --rm -v faa-airmen-data:/data/airmen ghcr.io/cyanheads/faa-airmen-registry-mcp-server:latest bun dist/cli/mirror.js init
docker run --rm -p 127.0.0.1:3010:3010 -v faa-airmen-data:/data/airmen ghcr.io/cyanheads/faa-airmen-registry-mcp-server:latest
```

The image defaults to HTTP transport, stateless session mode, and logs to `/var/log/faa-airmen-registry-mcp-server`; the last command publishes it on loopback only, at `http://127.0.0.1:3010/mcp`. To run it over stdio from an MCP client, use `"command": "docker"` with `"args": ["run", "-i", "--rm", "-v", "faa-airmen-data:/data/airmen", "-e", "MCP_TRANSPORT_TYPE=stdio", "ghcr.io/cyanheads/faa-airmen-registry-mcp-server:latest"]`. To build locally, `docker build -t faa-airmen-registry-mcp-server .`; OpenTelemetry peer dependencies are installed by default — build with `--build-arg OTEL_ENABLED=false` to omit them.

## Project structure

| Directory | Purpose |
|:---|:---|
| `src/mcp-server/tools` | Tool definitions (`*.tool.ts`), shared schemas, and lossless rendering. |
| `src/services/airmen` | FAA acquisition, streaming import, immutable snapshot lifecycle, queries, and reference tables. |
| `src/cli` | The `faa-airmen-registry-mirror` operator CLI. |
| `src/config` | Server-specific environment variable parsing and validation with Zod. |
| `skills/` | The published `faa-airmen-registry-guide` Agent Skill for agents calling the tools. |
| `tests/` | Synthetic-source lifecycle, query, and MCP contract tests. |

## Development guide

See [`CLAUDE.md`](./CLAUDE.md) for development guidelines and architectural rules. The short version:

- Handlers throw, framework catches — no `try/catch` in tool logic
- The snapshot is operator-owned and read-only; keep it in the service layer and use `ctx.state` only for tenant state
- Register new tools in the `createApp()` arrays in `src/index.ts`
- Validate source rows → normalize to domain types → return the output schema; never fabricate missing fields, never persist street addresses, and use synthetic identities in tests and examples

## Contributing

Issues are welcome. Run checks and tests before submitting:

```sh
bun run devcheck
bun run test
```

## License

This project is licensed under the Apache 2.0 License. See the [LICENSE](./LICENSE) file for details.
