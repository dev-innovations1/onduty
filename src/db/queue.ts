import { sql } from 'drizzle-orm';
import type { Db } from './client';

const VISIBILITY_TIMEOUT_SECONDS = 300;
const POLL_SECONDS = 5;

type Executor = Pick<Db, 'execute'>;

export type Job = { type: string; payload: unknown };
export type QueuedJob = { id: string; attempt: number; job: Job };

export async function enqueueJob(db: Executor, job: Job) {
  await db.execute(sql`select pgmq.send('jobs', ${JSON.stringify(job)}::jsonb)`);
}

export async function readJob(db: Executor): Promise<QueuedJob | undefined> {
  const result = await db.execute<QueuedJob>(sql`
    select msg_id as id, read_ct as attempt, message as job
    from pgmq.read_with_poll('jobs', ${VISIBILITY_TIMEOUT_SECONDS}::int, 1, ${POLL_SECONDS}::int)
  `);
  return result.rows[0];
}

export async function deleteJob(db: Executor, id: string) {
  await db.execute(sql`select pgmq.delete('jobs', ${id}::bigint)`);
}

export async function delayJob(db: Executor, id: string, seconds: number) {
  await db.execute(sql`select pgmq.set_vt('jobs', ${id}::bigint, ${seconds}::int)`);
}

export async function moveToDeadJobs(db: Db, { id, attempt, job }: QueuedJob, error: string) {
  const deadJob = JSON.stringify({ ...job, attempt, error });

  await db.transaction(async (tx) => {
    await tx.execute(sql`select pgmq.send('jobs_dead', ${deadJob}::jsonb)`);
    await deleteJob(tx, id);
  });
}
