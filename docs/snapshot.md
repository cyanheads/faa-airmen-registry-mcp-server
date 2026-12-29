# Snapshot lifecycle

A self-hosted server reads FAA airmen data from a local SQLite snapshot. The `faa-airmen-registry-mirror` CLI can build it manually, and HTTP deployments can opt in to scheduled refresh. The CLI and the server share `FAA_AIRMEN_MIRROR_DIR`. Both default to the platform user-data directory. The packaged annual statistics and static reference topics work without this snapshot. Refreshing the mirror leaves those datasets unchanged.

## Commands

| Command | What it does |
|:---|:---|
| `init` | Downloads the current FAA archive (about 57 MB) and builds a SQLite generation of about 1.75 GB; about 12 minutes in testing |
| `refresh` | Imports a new generation beside the current one (another ~1.75 GB) when the archive, import policy or storage schema changes |
| `verify` | Inspects the current generation's database and checks its row counts against the recorded metadata, listing any issues |
| `status` | Reports the snapshot state, including how many superseded generations there are and their size |
| `prune` | Deletes every generation `CURRENT` doesn't name, then prints what it removed and the bytes freed. Takes the writer lock and refuses unless the published snapshot is ready |

Run them as `npx -y --package @cyanheads/faa-airmen-registry-mcp-server faa-airmen-registry-mirror <command>`, as `node --env-file=.env dist/cli/mirror.js <command>` from a clone (the CLI doesn't load `.env` itself), or as `bun dist/cli/mirror.js <command>` inside the Docker image with the snapshot volume mounted at `/data/airmen`.

## Snapshot dates

The CLI `status` command and `faa_airmen_list_reference` topic `mirror_status` show the FAA calendar in full provenance. `fileCreationDate` and `uploadDate` can differ. `nextUploadDate` is the schedule the FAA posted when the archive was downloaded. Each value is a calendar date (`YYYY-MM-DD`). Missing or unreadable dates are omitted individually.

Dates first appear on a new import. A refresh with the same archive checksum, import policy and current storage schema keeps the original generation and its dates. Lookups stay offline. The scheduled date can pass without a new archive, so it does not change `ageDays` or `stale`.

## Disk

One generation is about 1.75 GB. Budget space for the generations you retain, the next generation, and the importer's 1 GiB free-space reserve.

## Scheduled HTTP refresh

Set `FAA_AIRMEN_REFRESH_CRON` to a cron expression such as `0 3 * * *` for daily refresh at 03:00 in the server process time zone. Set `TZ=UTC` alongside the cron setting to schedule in UTC. For Docker, pass the variables when starting the container and mount a writable `/data/airmen` volume. An unset or blank value disables scheduling. Stdio ignores the setting.

The scheduled job runs off the serving event loop and skips ticks while a refresh is already running or a CLI writer holds the lock. The last published snapshot remains available during import and after a prepublication failure. Use the `mirror_status` topic of `faa_airmen_list_reference` or the CLI `status` command to inspect refresh state and the last failure stage.

After a successful scheduled run, the server retains the current generation and its immediate published predecessor. If an older manifest has no predecessor record, cleanup waits for a new publication to establish it. Existing readers can finish against their open database. On systems that cannot remove a generation while a reader holds it, cleanup defers removal until a later successful tick, including a tick where the FAA archive is unchanged. Check the HTTP server log for cleanup warnings and CLI `status` for the superseded generations still on disk. Read-only deployments can leave scheduling off and run a writer separately.

## Pruning safely

Stop every server process or container that uses the mirror before running `prune`. This offline command also removes the published predecessor.

## City and ZIP

Street addresses are discarded before anything is stored. To keep city and ZIP, set `FAA_AIRMEN_INCLUDE_LOCATION=true` for both import and serving; a snapshot imported without it needs a `refresh` after enabling.

## Redaction

Output redaction (`FAA_AIRMEN_REDACT_PII`) is on by default and applies at serving time only; it never changes what the snapshot imports. A personal local install that wants the full surface (medical lookups and breakdowns, partial-name and city/ZIP searches, city and ZIP in output) sets `FAA_AIRMEN_REDACT_PII=false` on the server.
