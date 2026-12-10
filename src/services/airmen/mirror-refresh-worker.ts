/** Run one scheduled write in a separate event loop, with cooperative cancellation. */
import { parentPort, workerData } from 'node:worker_threads';
import type { ServerConfig } from '../../config/server-config.js';
import { AirmenMirror, type CleanupResult } from './airmen-mirror.js';
import { type MirrorStage, safeMirrorError } from './mirror-error.js';

/** Safe report sent back to the HTTP process after a refresh returns or fails. */
export type RefreshWorkerResult =
  | { status: 'complete'; cleanup: CleanupResult | undefined }
  | { status: 'failed'; message: string; stage: MirrorStage };

/** Shared startup state so cancellation survives shutdown before the worker listener exists. */
export interface RefreshWorkerData {
  cancellation: Int32Array<SharedArrayBuffer>;
  config: ServerConfig;
}

if (!parentPort) throw new Error('Scheduled refresh requires a worker parent.');
const { config, cancellation } = workerData as RefreshWorkerData;
const stop = new AbortController();
parentPort.once('message', () => stop.abort());
try {
  if (Atomics.load(cancellation, 0)) {
    parentPort.postMessage({
      status: 'failed',
      message: 'Scheduled mirror refresh was cancelled before it started.',
      stage: 'cancelled',
    } satisfies RefreshWorkerResult);
  } else {
    const cleanup = await new AirmenMirror(config).scheduledRefresh(stop.signal);
    parentPort.postMessage({ status: 'complete', cleanup } satisfies RefreshWorkerResult);
  }
} catch (error) {
  const { stage, message } = safeMirrorError(error, 'unavailable');
  parentPort.postMessage({ status: 'failed', message, stage } satisfies RefreshWorkerResult);
} finally {
  parentPort.close();
}
