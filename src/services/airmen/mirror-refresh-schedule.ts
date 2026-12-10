/** Register and supervise the HTTP-only mirror refresh job. */
import { Worker } from 'node:worker_threads';
import { configurationError, JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { logger, schedulerService } from '@cyanheads/mcp-ts-core/utils';
import type { ServerConfig } from '../../config/server-config.js';
import { MirrorError } from './mirror-error.js';
import type { RefreshWorkerData, RefreshWorkerResult } from './mirror-refresh-worker.js';

const JOB = 'faa-airmen-mirror-refresh';

function startWorker(config: ServerConfig) {
  const cancellation = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
  const worker = new Worker(new URL('./mirror-refresh-worker.js', import.meta.url), {
    workerData: { config, cancellation } satisfies RefreshWorkerData,
  });
  const finished = new Promise<RefreshWorkerResult>((resolve, reject) => {
    let result: RefreshWorkerResult | undefined;
    worker.once('message', (message: RefreshWorkerResult) => {
      result = message;
    });
    const interrupted = () =>
      new MirrorError(
        'interrupted',
        'Scheduled mirror worker stopped without reporting an outcome.',
      );
    worker.once('error', () => reject(interrupted()));
    worker.once('exit', (code) => {
      if (code === 0 && result) resolve(result);
      else reject(interrupted());
    });
  });
  return {
    finished,
    cancel() {
      Atomics.store(cancellation, 0, 1);
      worker.postMessage('cancel');
    },
  };
}

/** Start the configured cron and return its shutdown hook, or leave scheduling off. */
export async function scheduleMirrorRefresh(config: ServerConfig, transport: 'http' | 'stdio') {
  if (transport !== 'http' || !config.refreshCron) return;
  let stopping = false;
  let active: ReturnType<typeof startWorker> | undefined;
  try {
    await schedulerService.schedule(
      JOB,
      config.refreshCron,
      async (ctx) => {
        if (stopping) return;
        active = startWorker(config);
        try {
          const result = await active.finished;
          if (result.status === 'failed') {
            if (result.stage === 'cancelled' && stopping) return;
            if (result.stage === 'lock') {
              logger.warning(
                'Scheduled mirror refresh skipped because another writer holds the lock.',
                ctx,
              );
              return;
            }
            throw new MirrorError(result.stage, result.message);
          }
          if (result.cleanup?.scanFailed || result.cleanup?.failed.length)
            logger.warning(
              'Mirror cleanup failed and will retry after the next successful refresh.',
              {
                ...ctx,
                ...result.cleanup,
              },
            );
        } finally {
          active = undefined;
        }
      },
      'Refresh the FAA airmen mirror and retire superseded generations',
    );
  } catch (error) {
    if (error instanceof McpError && error.code === JsonRpcErrorCode.InvalidParams)
      throw configurationError('FAA_AIRMEN_REFRESH_CRON must be a valid cron expression.');
    throw error;
  }
  schedulerService.start(JOB);
  return async () => {
    stopping = true;
    schedulerService.remove(JOB);
    const running = active;
    if (!running) return;
    running.cancel();
    await running.finished;
  };
}
