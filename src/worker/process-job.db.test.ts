import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { enqueueJob, readJob } from '@/db/queue';
import { createTestDatabase, runMigrations } from '@/db/test-database';
import { processJob } from './process-job';

const job = { type: 'greet', payload: { name: 'Ann' } };
const greet = vi.fn<(payload: unknown) => Promise<void>>();

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
  runMigrations(database.url);
});

afterAll(() => database.drop());

beforeEach(async () => {
  greet.mockReset();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await database.db.execute(sql`truncate pgmq.q_jobs, pgmq.q_jobs_dead`);
});

async function selectRows(query: ReturnType<typeof sql>) {
  return (await database.db.execute(query)).rows;
}

const waitingJobs = () =>
  selectRows(sql`
    select read_ct as attempt, round(extract(epoch from vt - now()))::int as delay
    from pgmq.q_jobs
  `);
const deadJobs = () => selectRows(sql`select message from pgmq.q_jobs_dead`);

async function processAttempt(attempt: number) {
  await database.db.execute(
    sql`update pgmq.q_jobs set vt = now() - interval '1 second', read_ct = ${attempt - 1}`,
  );
  const queued = await readJob(database.db);
  await processJob(database.db, { greet }, queued!);
}

it('runs a job once and removes it', async () => {
  await enqueueJob(database.db, job);
  await processAttempt(1);

  expect(greet).toHaveBeenCalledExactlyOnceWith(job.payload);
  expect(await waitingJobs()).toEqual([]);
  expect(await deadJobs()).toEqual([]);
});

it.each([
  [1, 10],
  [2, 20],
  [3, 40],
  [4, 80],
])('after failed attempt %i waits %i seconds', async (attempt, seconds) => {
  greet.mockRejectedValue(new Error('Slack is down'));
  await enqueueJob(database.db, job);
  await processAttempt(attempt);

  const [waiting] = await waitingJobs();
  expect(waiting?.attempt).toBe(attempt);
  expect(waiting?.delay).toBeGreaterThan(seconds - 5);
  expect(waiting?.delay).toBeLessThanOrEqual(seconds);
  expect(await deadJobs()).toEqual([]);
});

it('succeeds on a retry', async () => {
  greet.mockRejectedValueOnce(new Error('Slack is down'));
  await enqueueJob(database.db, job);
  await processAttempt(1);
  await processAttempt(2);

  expect(greet).toHaveBeenCalledTimes(2);
  expect(await waitingJobs()).toEqual([]);
  expect(await deadJobs()).toEqual([]);
});

it('moves a job to the dead queue after the fifth failure', async () => {
  greet.mockRejectedValue(new Error('Slack is down'));
  await enqueueJob(database.db, job);
  await processAttempt(5);

  expect(await waitingJobs()).toEqual([]);
  expect(await deadJobs()).toEqual([{ message: { ...job, attempt: 5, error: 'Slack is down' } }]);
});

it('does not run a job again when the worker died during the last attempt', async () => {
  await enqueueJob(database.db, job);
  await processAttempt(6);

  expect(greet).not.toHaveBeenCalled();
  expect(await waitingJobs()).toEqual([]);
  expect(await deadJobs()).toHaveLength(1);
});

it('moves a job of an unknown type to the dead queue at once', async () => {
  await enqueueJob(database.db, { type: 'missing', payload: {} });
  await processAttempt(1);

  expect(await waitingJobs()).toEqual([]);
  expect(await deadJobs()).toMatchObject([{ message: { error: 'Unknown job type' } }]);
});

it('does not enqueue a job when the transaction is rolled back', async () => {
  const transaction = database.db.transaction(async (tx) => {
    await enqueueJob(tx, job);
    throw new Error('rollback');
  });

  await expect(transaction).rejects.toThrow('rollback');
  expect(await waitingJobs()).toEqual([]);
});
