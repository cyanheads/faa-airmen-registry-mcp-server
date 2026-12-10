/** Separate process holding a real SQLite lease until its parent requests a query. */
import { once } from 'node:events';
import { AirmenMirror } from '../../src/services/airmen/airmen-mirror.js';

const mirrorDir = process.argv[2];
if (!mirrorDir) throw new Error('Expected a fixture mirror directory.');
using lease = await new AirmenMirror({
  mirrorDir,
  includeLocation: false,
  redactPii: true,
  staleAfterDays: 45,
}).acquire();
const query = once(process.stdin, 'data');
process.stdout.write(`${lease.metadata.generationId}\n`);
await query;
const rows = lease.db.prepare('SELECT unique_id FROM airmen').all();
process.stdout.write(`${JSON.stringify(rows)}\n`);
process.stdin.pause();
