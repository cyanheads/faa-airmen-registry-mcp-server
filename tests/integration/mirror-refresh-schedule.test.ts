/** Online refresh behavior with real SQLite generations and a separate reader process. */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { schedulerService } from '@cyanheads/mcp-ts-core/utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getServerConfig } from '../../src/config/server-config.js';
import { listReferenceTool } from '../../src/mcp-server/tools/definitions/list-reference.tool.js';
import { AirmenMirror } from '../../src/services/airmen/airmen-mirror.js';
import { initAirmenRegistryService } from '../../src/services/airmen/airmen-registry-service.js';
import { scheduleMirrorRefresh } from '../../src/services/airmen/mirror-refresh-schedule.js';
import {
  basicRow,
  certificateRow,
  sourceFetch,
  sourceFiles,
  zipSource,
} from '../helpers/airmen-source.js';
import { renderedResult } from '../helpers/airmen-tools.js';

const race = vi.hoisted(() => ({
  afterReadCurrent: undefined as (() => Promise<void>) | undefined,
}));
vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...fs,
    readFile: async (...args: Parameters<typeof fs.readFile>) => {
      const bytes = await fs.readFile(...args);
      if (typeof args[0] === 'string' && basename(args[0]) === 'CURRENT' && race.afterReadCurrent) {
        const publish = race.afterReadCurrent;
        race.afterReadCurrent = undefined;
        await publish();
      }
      return bytes;
    },
  };
});

describe('HTTP mirror scheduling', () => {
  const config = getServerConfig();

  it('ignores a schedule in stdio and leaves HTTP disabled when unset', async () => {
    await expect(
      scheduleMirrorRefresh({ ...config, refreshCron: 'invalid' }, 'stdio'),
    ).resolves.toBeUndefined();
    await expect(
      scheduleMirrorRefresh({ ...config, refreshCron: undefined }, 'http'),
    ).resolves.toBeUndefined();
    expect(schedulerService.listJobs()).toEqual([]);
  });

  it.each(['invalid', '0 0 0 * * * *', '0 0 31 2 *'])(
    'rejects invalid HTTP schedule %s with a named configuration error',
    async (refreshCron) => {
      await expect(scheduleMirrorRefresh({ ...config, refreshCron }, 'http')).rejects.toMatchObject(
        {
          code: JsonRpcErrorCode.ConfigurationError,
          message: expect.stringContaining('FAA_AIRMEN_REFRESH_CRON'),
        },
      );
      expect(schedulerService.listJobs()).toEqual([]);
    },
  );

  it('registers a valid HTTP schedule and removes its timer on teardown', async () => {
    const refreshCron = '0 3 * * *';
    const stop = await scheduleMirrorRefresh({ ...config, refreshCron }, 'http');
    try {
      expect(schedulerService.listJobs()).toMatchObject([{ schedule: refreshCron }]);
    } finally {
      await stop?.();
    }
    expect(schedulerService.listJobs()).toEqual([]);
  });
});

describe('online mirror retention', () => {
  let directory: string;
  const config = () => ({
    mirrorDir: directory,
    includeLocation: false,
    redactPii: true,
    staleAfterDays: 45,
  });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'faa-refresh-schedule-'));
  });
  afterEach(async () => {
    race.afterReadCurrent = undefined;
    await rm(directory, { recursive: true, force: true });
  });
  function mirror(id: string) {
    const data = zipSource(
      sourceFiles({
        pilotBasic: [basicRow(id)],
        nonpilotBasic: [basicRow(id)],
        pilotCert: [certificateRow(id)],
        nonpilotCert: [certificateRow(id, false)],
      }),
    );
    return new AirmenMirror(config(), { fetch: sourceFetch(data) });
  }

  it('keeps a lease readable in another process and retries deferred deletion on the same archive', async () => {
    const initial = (await mirror('A9999999').initialize()).provenance!.generationId;
    const helper = fileURLToPath(new URL('../helpers/hold-airmen-lease.ts', import.meta.url));
    const child = spawn('bun', [helper, directory], { stdio: ['pipe', 'pipe', 'inherit'] });
    const exit = once(child, 'close');
    const lines = createInterface({ input: child.stdout });
    const output = lines[Symbol.asyncIterator]();
    try {
      expect((await output.next()).value).toBe(initial);
      await mirror('C9999998').scheduledRefresh();
      const latest = mirror('A9999997');
      const report = await latest.scheduledRefresh();
      if (process.platform === 'darwin') expect(report?.failed).toEqual([initial]);
      child.stdin.end('query\n');
      expect((await output.next()).value).toBe('[{"unique_id":"A9999999"}]');
      expect(await exit).toEqual([0, null]);
      expect(await latest.scheduledRefresh()).toEqual({ failed: [], scanFailed: false });
      expect(await readdir(directory)).not.toContain(initial);
    } finally {
      lines.close();
      if (child.exitCode === null) child.kill();
      await exit;
    }
  });

  it('reports a nested failed deletion and retries it after an unchanged refresh', async () => {
    const original = mirror('A9999999');
    const current = (await original.initialize()).provenance!.generationId;
    const orphan = `generation-${randomUUID()}`;
    const nested = join(directory, orphan, 'nested', 'locked');
    await mkdir(nested, { recursive: true });
    await writeFile(join(nested, 'artifact'), '');
    await chmod(nested, 0o500);
    try {
      expect(await original.scheduledRefresh()).toEqual({ failed: [orphan], scanFailed: false });
    } finally {
      await chmod(nested, 0o700);
    }
    expect(await original.scheduledRefresh()).toEqual({ failed: [], scanFailed: false });
    expect(await readdir(directory)).toContain(current);
    expect(await readdir(directory)).not.toContain(orphan);
  });

  it('reacquires CURRENT when two publications retire the pointer a reader just fetched', async () => {
    const original = (await mirror('A9999999').initialize()).provenance!.generationId;
    race.afterReadCurrent = async () => {
      await mirror('C9999998').scheduledRefresh();
      await mirror('A9999997').scheduledRefresh();
      expect(await readdir(directory)).not.toContain(original);
    };
    using lease = await mirror('A9999999').acquire();
    expect(lease.db.prepare('SELECT unique_id FROM airmen').all()).toEqual([
      { unique_id: 'A9999997' },
    ]);
  });

  it('opens and queries a snapshot while its directory is read-only', async () => {
    const source = mirror('A9999999');
    await source.initialize();
    await chmod(directory, 0o500);
    try {
      using lease = await source.acquire();
      expect(lease.db.prepare('SELECT unique_id FROM airmen').all()).toEqual([
        { unique_id: 'A9999999' },
      ]);
    } finally {
      await chmod(directory, 0o700);
    }
  });

  it('leaves CURRENT serving after acquisition failure and exposes the stage on both response surfaces', async () => {
    const initial = (await mirror('A9999999').initialize()).provenance!.generationId;
    const failing = new AirmenMirror(config(), {
      fetch: (() => Promise.resolve(new Response('', { status: 403 }))) as typeof fetch,
    });
    await expect(failing.scheduledRefresh()).rejects.toMatchObject({ stage: 'acquisition' });
    initAirmenRegistryService(config());
    const result = await runToolContract(listReferenceTool, { topic: 'mirror_status' });
    expect(result.structuredContent).toMatchObject({
      mirrorStatus: {
        refreshState: 'failed',
        lastRefreshFailure: 'acquisition',
        provenance: { generationId: initial },
      },
    });
    expect(renderedResult(result.content)).toEqual(result.structuredContent);
  });
});
