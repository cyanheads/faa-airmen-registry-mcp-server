# faa-airmen-registry-mcp-server - Directory Structure

Generated on: 2026-12-29 04:37:57

```text
faa-airmen-registry-mcp-server/
├── .claude-plugin/
│   └── plugin.json
├── .codex-plugin/
│   ├── mcp.json
│   └── plugin.json
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   └── codeql.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── FUNDING.yml
│   └── SECURITY.md
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── changelog/
│   ├── 0.1.x/
│   ├── 0.2.x/
│   ├── 0.3.x/
│   ├── 0.4.x/
│   ├── 0.5.x/
│   └── template.md
├── docs/
│   ├── design.md
│   └── snapshot.md
├── framework-skills/
│   ├── add-app-tool/
│   │   └── SKILL.md
│   ├── add-prompt/
│   │   └── SKILL.md
│   ├── add-resource/
│   │   └── SKILL.md
│   ├── add-service/
│   │   └── SKILL.md
│   ├── add-skill/
│   │   └── SKILL.md
│   ├── add-test/
│   │   └── SKILL.md
│   ├── add-tool/
│   │   └── SKILL.md
│   ├── api-auth/
│   │   └── SKILL.md
│   ├── api-canvas/
│   │   └── SKILL.md
│   ├── api-config/
│   │   └── SKILL.md
│   ├── api-context/
│   │   └── SKILL.md
│   ├── api-errors/
│   │   └── SKILL.md
│   ├── api-linter/
│   │   └── SKILL.md
│   ├── api-mirror/
│   │   └── SKILL.md
│   ├── api-services/
│   │   ├── references/
│   │   │   ├── graph.md
│   │   │   ├── llm.md
│   │   │   └── speech.md
│   │   └── SKILL.md
│   ├── api-telemetry/
│   │   └── SKILL.md
│   ├── api-testing/
│   │   └── SKILL.md
│   ├── api-utils/
│   │   ├── references/
│   │   │   ├── formatting.md
│   │   │   ├── parsing.md
│   │   │   └── security.md
│   │   └── SKILL.md
│   ├── api-workers/
│   │   └── SKILL.md
│   ├── code-simplifier/
│   │   └── SKILL.md
│   ├── design-mcp-server/
│   │   └── SKILL.md
│   ├── field-test/
│   │   └── SKILL.md
│   ├── git-wrapup/
│   │   └── SKILL.md
│   ├── maintenance/
│   │   └── SKILL.md
│   ├── orchestrations/
│   │   ├── workflows/
│   │   │   ├── field-test-fix.md
│   │   │   ├── fix-wrapup-release.md
│   │   │   ├── greenfield-build.md
│   │   │   └── maintenance-release.md
│   │   └── SKILL.md
│   ├── polish-docs-meta/
│   │   ├── references/
│   │   │   ├── agent-protocol.md
│   │   │   ├── package-meta.md
│   │   │   ├── readme.md
│   │   │   └── server-json.md
│   │   └── SKILL.md
│   ├── release-and-publish/
│   │   └── SKILL.md
│   ├── release-pr-review/
│   │   └── SKILL.md
│   ├── report-issue-framework/
│   │   └── SKILL.md
│   ├── report-issue-local/
│   │   └── SKILL.md
│   ├── security-pass/
│   │   └── SKILL.md
│   ├── setup/
│   │   └── SKILL.md
│   ├── techniques/
│   │   ├── references/
│   │   │   └── outline-on-overflow.md
│   │   └── SKILL.md
│   └── tool-defs-analysis/
│       └── SKILL.md
├── scripts/
│   ├── build-changelog.ts
│   ├── build.ts
│   ├── check-dependency-specifiers.ts
│   ├── check-docs-sync.ts
│   ├── check-framework-antipatterns.ts
│   ├── check-skill-versions.ts
│   ├── check-skills-sync.ts
│   ├── clean-mcpb.ts
│   ├── clean.ts
│   ├── devcheck.ts
│   ├── generate-statistics.py
│   ├── install-otel.ts
│   ├── lint-mcp.ts
│   ├── lint-packaging.ts
│   ├── list-skills.ts
│   ├── release-github.ts
│   └── tree.ts
├── skills/
│   └── faa-airmen-registry-guide/
│       └── SKILL.md
├── src/
│   ├── cli/
│   │   ├── mirror-command.ts
│   │   └── mirror.ts
│   ├── config/
│   │   └── server-config.ts
│   ├── mcp-server/
│   │   ├── prompts/
│   │   │   └── definitions/
│   │   ├── resources/
│   │   │   └── definitions/
│   │   └── tools/
│   │       ├── definitions/
│   │       │   ├── check-medical-status.tool.ts
│   │       │   ├── count-airmen.tool.ts
│   │       │   ├── get-statistics.tool.ts
│   │       │   ├── get-type-ratings.tool.ts
│   │       │   ├── list-reference.tool.ts
│   │       │   ├── search-instructors.tool.ts
│   │       │   ├── verify-certificate.tool.ts
│   │       │   └── verify-remote-pilot.tool.ts
│   │       ├── render.ts
│   │       └── schemas.ts
│   ├── services/
│   │   └── airmen/
│   │       ├── aircraft-models.ts
│   │       ├── airmen-mirror.ts
│   │       ├── airmen-registry-service.ts
│   │       ├── airmen-statistics.ts
│   │       ├── contracts.ts
│   │       ├── credential-filters.ts
│   │       ├── importer.ts
│   │       ├── mirror-error.ts
│   │       ├── mirror-refresh-schedule.ts
│   │       ├── mirror-refresh-worker.ts
│   │       ├── name-predicate.ts
│   │       ├── reference.ts
│   │       ├── source.ts
│   │       ├── statistics-data.ts
│   │       ├── type-ratings.ts
│   │       └── types.ts
│   └── index.ts
├── tests/
│   ├── config/
│   │   └── server-config.test.ts
│   ├── fuzz/
│   │   └── airmen-tools.fuzz.test.ts
│   ├── helpers/
│   │   ├── airmen-source.ts
│   │   ├── airmen-tools.ts
│   │   └── hold-airmen-lease.ts
│   ├── integration/
│   │   ├── airmen-mirror.test.ts
│   │   ├── airmen-registry-service.test.ts
│   │   ├── airmen-source.test.ts
│   │   ├── airmen-tools-contract.test.ts
│   │   ├── count-airmen.test.ts
│   │   ├── credential-filters.test.ts
│   │   ├── get-statistics.test.ts
│   │   ├── mirror-cli.test.ts
│   │   └── mirror-refresh-schedule.test.ts
│   ├── prompts/
│   ├── resources/
│   ├── scripts/
│   │   ├── mcpb-agent-docs.test.ts
│   │   └── test_generate_statistics.py
│   ├── services/
│   │   └── airmen/
│   │       └── identity-keys.test.ts
│   ├── smoke/
│   └── tools/
│       └── airmen-render.test.ts
├── .dockerignore
├── .env.example
├── .gitattributes
├── .gitignore
├── .mcpbignore
├── AGENTS.md
├── biome.json
├── bun.lock
├── bunfig.toml
├── CHANGELOG.md
├── CLAUDE.md
├── devcheck.config.json
├── Dockerfile
├── LICENSE
├── manifest.json
├── mcp.json
├── package.json
├── plugin.json
├── README.md
├── server.json
├── tsconfig.build.json
├── tsconfig.json
├── tsconfig.scripts.json
└── vitest.config.ts
```

_Note: This tree excludes files and directories matched by .gitignore and default patterns._
