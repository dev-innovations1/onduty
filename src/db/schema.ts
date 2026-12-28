import { jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export const eventSource = pgEnum('event_source', ['github', 'slack']);
export const runStatus = pgEnum('run_status', ['queued', 'running', 'succeeded', 'failed']);
export const approvalStatus = pgEnum('approval_status', [
  'pending',
  'approved',
  'rejected',
  'expired',
]);

export const events = pgTable(
  'events',
  {
    id: uuid().primaryKey().defaultRandom(),
    source: eventSource().notNull(),
    externalId: text('external_id').notNull(),
    type: text().notNull(),
    payload: jsonb().notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('events_source_external_id_unique').on(table.source, table.externalId)],
);

export const runs = pgTable('runs', {
  id: uuid().primaryKey().defaultRandom(),
  eventId: uuid('event_id').references(() => events.id),
  kind: text().notNull(),
  status: runStatus().notNull().default('queued'),
  error: text(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const approvals = pgTable('approvals', {
  id: uuid().primaryKey().defaultRandom(),
  runId: uuid('run_id')
    .notNull()
    .references(() => runs.id),
  action: text().notNull(),
  payload: jsonb().notNull(),
  status: approvalStatus().notNull().default('pending'),
  decidedBy: text('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
