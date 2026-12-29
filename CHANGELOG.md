# Changelog

All notable changes to this project. Each entry links to its full per-version file in [changelog/](changelog/).

## [0.5.0](changelog/0.5.x/0.5.0.md) — 2026-12-28 · ⚠️ Breaking

Read FAA annual statistics offline and count airmen by country in a local snapshot.

## [0.4.1](changelog/0.4.x/0.4.1.md) — 2026-12-19

List tools return up to 500 entries per page and let you follow matches past offset 10,000 by default.

## [0.4.0](changelog/0.4.x/0.4.0.md) — 2026-12-10

Count distinct airmen by state or FAA region

## [0.3.2](changelog/0.3.x/0.3.2.md) — 2026-11-11 · 🛡️ Security

Redact personal lookup fields in failed-call logs

## [0.3.1](changelog/0.3.x/0.3.1.md) — 2026-10-29

A published mirror stays ready when REFRESH.json is damaged, state accepts only the 62 USPS codes, and zero-result and size-cut pages say what to do next. Tool text states get_type_ratings scope and the Unique ID sources.

## [0.3.0](changelog/0.3.x/0.3.0.md) — 2026-10-28

Publishes the faa-airmen-registry-guide Agent Skill over MCP and in every package, and moves to mcp-ts-core 0.13.18, which stops the HTTP transport's per-request memory growth under Bun.

## [0.2.1](changelog/0.2.x/0.2.1.md) — 2026-10-25

Framework maintenance updates source-link rendering, error text, and HTTP session defaults.

## [0.2.0](changelog/0.2.x/0.2.0.md) — 2026-10-21 · ⚠️ Breaking

Name searches match whole words by default, verify_certificate filters by level, rating, and type rating, and FAA_AIRMEN_REDACT_PII is on by default, restricting people searches to a full name or Unique ID.

## [0.1.1](changelog/0.1.x/0.1.1.md) — 2026-10-20

Research FAA airmen certificates offline with six read-only tools and an operator-managed local snapshot.
