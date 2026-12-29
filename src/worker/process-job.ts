import type { Db } from '@/db/client';
import { delayJob, deleteJob, moveToDeadJobs, type QueuedJob } from '@/db/queue';

const MAX_ATTEMPTS = 5;
const FIRST_RETRY_SECONDS = 10;

export type JobHandlers = Record<string, (payload: unknown) => Promise<void>>;

export async function processJob(db: Db, handlers: JobHandlers, queued: QueuedJob) {
  const handler = handlers[queued.job.type];

  if (!handler) {
    return failJob(db, queued, 'Unknown job type');
  }
  if (queued.attempt > MAX_ATTEMPTS) {
    return failJob(db, queued, 'Worker stopped during the last attempt');
  }

  try {
    await handler(queued.job.payload);
  } catch (error) {
    return retryOrFail(db, queued, error instanceof Error ? error.message : String(error));
  }

  await deleteJob(db, queued.id);
  console.log(`Job ${queued.id} (${queued.job.type}) succeeded`);
}

async function retryOrFail(db: Db, queued: QueuedJob, error: string) {
  if (queued.attempt >= MAX_ATTEMPTS) {
    return failJob(db, queued, error);
  }

  const delay = FIRST_RETRY_SECONDS * 2 ** (queued.attempt - 1);
  await delayJob(db, queued.id, delay);
  console.warn(`Job ${queued.id} (${queued.job.type}) will retry in ${delay}s: ${error}`);
}

async function failJob(db: Db, queued: QueuedJob, error: string) {
  await moveToDeadJobs(db, queued, error);
  console.error(`Job ${queued.id} (${queued.job.type}) failed: ${error}`);
}
