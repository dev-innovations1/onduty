import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { approvals, events, runs } from './schema';
import { createTestDatabase, runMigrations } from './test-database';

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
  runMigrations(database.url);
});

afterAll(() => database.drop());

it('can run migrations again without changes', () => {
  expect(() => runMigrations(database.url)).not.toThrow();
});

it('enables pgmq', async () => {
  const result = await database.db.execute(
    sql`select extname from pg_extension where extname = 'pgmq'`,
  );

  expect(result.rows).toHaveLength(1);
});

it('rejects a duplicate event from the same source', async () => {
  const event = { source: 'github' as const, externalId: 'delivery-1', type: 'push', payload: {} };
  await database.db.insert(events).values(event);

  await expect(database.db.insert(events).values(event)).rejects.toMatchObject({
    cause: { code: '23505' },
  });
  await expect(
    database.db.insert(events).values({ ...event, source: 'slack' }),
  ).resolves.toBeDefined();
});

it('stores a run without an event and links an approval to it', async () => {
  const [run] = await database.db.insert(runs).values({ kind: 'daily-report' }).returning();
  expect(run).toMatchObject({ eventId: null, status: 'queued' });

  const [approval] = await database.db
    .insert(approvals)
    .values({ runId: run!.id, action: 'comment', payload: {}, expiresAt: new Date() })
    .returning();
  expect(approval).toMatchObject({ runId: run!.id, status: 'pending' });
});

it.each(['runs', 'approvals'])('rejects an unknown status in %s', async (table) => {
  const query = sql`update ${sql.identifier(table)} set status = 'unknown'`;

  await expect(database.db.execute(query)).rejects.toMatchObject({ cause: { code: '22P02' } });
});

it('stores every date with a time zone', async () => {
  const result = await database.db.execute(sql`
    select column_name from information_schema.columns
    where table_schema = 'public' and data_type in ('date', 'timestamp without time zone')
  `);

  expect(result.rows).toEqual([]);
});
