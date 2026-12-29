import { createDb } from '@/db/client';
import { readJob } from '@/db/queue';
import { parseEnv } from '@/lib/env';
import { processJob, type JobHandlers } from './process-job';

const handlers: JobHandlers = {};
const shutdown = new AbortController();

async function runWorker() {
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  console.log('Worker started');

  try {
    while (!shutdown.signal.aborted) {
      const queued = await readJob(db);
      if (queued) await processJob(db, handlers, queued);
    }
  } finally {
    await db.$client.end();
  }
  console.log('Worker stopped');
}

process.once('SIGINT', () => shutdown.abort());
process.once('SIGTERM', () => shutdown.abort());

runWorker();
