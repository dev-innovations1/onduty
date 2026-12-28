import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';
import { createDb } from './client';
import { approvals, events, runs } from './schema';

const databaseName = `onduty_test_${randomUUID().replaceAll('-', '')}`;
const { DATABASE_URL } = parseEnv(process.env);
const admin = createDb(urlFor('postgres'));
const testUrl = urlFor(databaseName);
const db = createDb(testUrl);

function urlFor(name: string) {
  const url = new URL(DATABASE_URL);
  url.pathname = `/${name}`;
  return url.toString();
}

function runMigrations() {
  execFileSync('npm', ['run', 'db:migrate'], {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });
}

beforeAll(async () => {
  await admin.execute(sql`create database ${sql.identifier(databaseName)}`);
  runMigrations();
});

afterAll(async () => {
  await db.$client.end();
  await admin.execute(sql`drop database if exists ${sql.identifier(databaseName)}`);
  await admin.$client.end();
});

it('can run migrations again without changes', () => {
  expect(runMigrations).not.toThrow();
});

it('enables pgmq', async () => {
  const result = await db.execute(sql`select extname from pg_extension where extname = 'pgmq'`);

  expect(result.rows).toHaveLength(1);
});

it('rejects a duplicate event from the same source', async () => {
  const event = { source: 'github' as const, externalId: 'delivery-1', type: 'push', payload: {} };
  await db.insert(events).values(event);

  await expect(db.insert(events).values(event)).rejects.toMatchObject({ cause: { code: '23505' } });
  await expect(db.insert(events).values({ ...event, source: 'slack' })).resolves.toBeDefined();
});

it('stores a run without an event and links an approval to it', async () => {
  const [run] = await db.insert(runs).values({ kind: 'daily-report' }).returning();
  expect(run).toMatchObject({ eventId: null, status: 'queued' });

  const [approval] = await db
    .insert(approvals)
    .values({ runId: run!.id, action: 'comment', payload: {}, expiresAt: new Date() })
    .returning();
  expect(approval).toMatchObject({ runId: run!.id, status: 'pending' });
});

it.each(['runs', 'approvals'])('rejects an unknown status in %s', async (table) => {
  const query = sql`update ${sql.identifier(table)} set status = 'unknown'`;

  await expect(db.execute(query)).rejects.toMatchObject({ cause: { code: '22P02' } });
});

it('stores every date with a time zone', async () => {
  const result = await db.execute(sql`
    select column_name from information_schema.columns
    where table_schema = 'public' and data_type in ('date', 'timestamp without time zone')
  `);

  expect(result.rows).toEqual([]);
});
